import { authenticate, identity, session } from './auth.mjs'

export function catalogOf(categories, search) {
  const blocks = new Map(search.map((n) => [n.id, new Map(n.blocks.map((b) => [b.id, b.text]))]))
  const catalog = new Map()
  for (const section of categories) {
    catalog.set('@' + section.id, { navigation: true })
    for (const group of section.groups)
      for (const n of group.notes)
        catalog.set(n.id, { locked: !!n.locked, blocks: blocks.get(n.id) })
  }
  catalog.set('@home', { navigation: true })
  catalog.set('@about', { navigation: true })
  catalog.set('@archives', { navigation: true })
  return catalog
}
function group(rows, user, owner) {
  const map = new Map()
  for (const m of rows) {
    const t = map.get(m.thread) || {
      id: m.thread,
      block: m.block,
      start: m.offset16,
      quote: m.quote,
      messages: [],
    }
    t.messages.push({
      id: m.id,
      text: m.body,
      at: m.created,
      author: m.login,
      canDelete: owner || user?.uid === m.uid,
    })
    map.delete(m.thread)
    map.set(m.thread, t)
  }
  return [...map.values()].reverse()
}
export function shanghai(now) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10)
}
async function stats(sql, url, today, json) {
  const unit = url.searchParams.get('unit') || 'day'
  const end = url.searchParams.get('end') || today
  if (
    !/^20\d\d-\d\d-\d\d$/.test(end) ||
    isNaN(Date.parse(end)) ||
    new Date(end).toISOString().slice(0, 10) !== end ||
    end > today
  )
    return json({}, 400)
  const period = { day: [14, 10], month: [12, 7], year: [5, 4] }
  if (!Object.hasOwn(period, unit)) return json({}, 400)
  const [count, len] = period[unit]
  const points = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(end)
    if (unit === 'day') d.setUTCDate(d.getUTCDate() - i)
    else if (unit === 'month') d.setUTCMonth(d.getUTCMonth() - i, 1)
    else d.setUTCFullYear(d.getUTCFullYear() - i, 0, 1)
    points.push({ label: d.toISOString().slice(0, len), views: 0, reads: 0 })
  }
  const { results } = await sql(
    "SELECT substr(day,1,?) AS label, count(*) AS views, sum(CASE WHEN page LIKE '@%' THEN 0 ELSE 1 END) AS reads FROM views WHERE day>=? AND day<=? GROUP BY label",
    len,
    points[0].label,
    end,
  ).all()
  for (const p of points)
    Object.assign(
      p,
      results.find((r) => r.label === p.label),
    )
  return json({ unit, today, end, points })
}

export async function handle(request, env, catalog, { now = Date.now(), outbound = fetch } = {}) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method
  const origin = request.headers.get('Origin')
  const allowed = new URL(env.SITE_URL).origin
  if (origin && origin !== allowed) return new Response(null, { status: 403 })
  const headers = {
    'Cache-Control': 'private, no-store',
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const json = (body, status = 200) => Response.json(body, { status, headers })
  const fail = (status, error) => json({ error }, status)
  const sql = (query, ...args) => env.DB.prepare(query).bind(...args)
  async function input() {
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      throw new SyntaxError()
    const body = await request.text()
    if (body.length > 4096) throw new SyntaxError()
    const result = JSON.parse(body)
    if (!result || typeof result !== 'object') throw new SyntaxError()
    return result
  }
  try {
    // Only the Cloudflare deployment binds this limiter. Keep IPs out of D1.
    if (env.API_LIMIT) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
      const { success } = await env.API_LIMIT.limit({ key: 'wonderland:' + ip })
      if (!success) return fail(429, '请求过于频繁，请稍后重试')
    }
    // Publish shared packets outside the public Pages repository and its Git history.
    if (method === 'GET' && /^\/api\/bundles\/[a-f0-9]{40}\.json$/.test(path) && env.BUNDLES) {
      const asset = new URL('/' + path.split('/').pop(), url.origin)
      const response = await env.BUNDLES.fetch(new Request(asset))
      if (!response.ok) return fail(404, '分享链接不可用')
      return new Response(response.body, {
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
      })
    }
    const user = await session(request, sql, now)
    const owner = !!identity(user, env)?.owner
    if (path.startsWith('/api/auth/'))
      return await authenticate({ request, url, env, sql, now, json, input, user, outbound })
    if (request.headers.has('Authorization') && !user) return fail(401, '登录已过期，请重新登录')
    const today = shanghai(now)
    if (path === '/api/admin/stats' && method === 'GET') {
      if (!owner) return fail(user ? 403 : 401, '仅站主可查看全站统计')
      return await stats(sql, url, today, json)
    }
    const match = path.match(
      /^\/api\/articles\/([@\w-]+)(?:\/(view|like|comments)(?:\/([a-f0-9-]{36}))?)?$/,
    )
    if (!match || !catalog.has(match[1])) return fail(404, '未找到文章')
    const [, id, action, target] = match,
      note = catalog.get(id)
    if (action === 'view' && method === 'POST' && !target) {
      const { event } = await input()
      if (typeof event !== 'string' || !/^[\da-f-]{36}$/.test(event)) return fail(400, '无效访问')
      if (!owner) await sql('INSERT OR IGNORE INTO views VALUES (?,?,?)', event, id, today).run()
      return json({})
    }
    if (note.navigation) return json({}, 404)
    if (!action && method === 'GET') {
      const queries = [
        sql('SELECT count(*) AS views FROM views WHERE page=?', id),
        sql(
          'SELECT count(*) AS total,coalesce(max(uid=?),0) AS liked FROM votes WHERE article=?',
          user?.uid || '',
          id,
        ),
      ]
      if (!note.locked)
        queries.push(sql('SELECT * FROM comments WHERE article=? ORDER BY created,rowid', id))
      const [views, likes, comments] = await env.DB.batch(queries)
      const { total, liked } = likes.results[0]
      return json({
        views: views.results[0].views,
        total,
        liked: !!liked,
        threads: group(comments?.results || [], user, owner),
      })
    }
    if (!user) return fail(401, '请先登录 GitHub')
    if (action === 'like' && method === 'PUT' && !target) {
      const { liked } = await input()
      if (typeof liked !== 'boolean') return json({}, 400)
      await sql(
        liked
          ? 'INSERT OR IGNORE INTO votes VALUES (?,?)'
          : 'DELETE FROM votes WHERE article=? AND uid=?',
        id,
        user.uid,
      ).run()
      return json({})
    }
    if (action !== 'comments' || note.locked) return fail(403, '该文章未开放讨论')
    if (method === 'DELETE' && target) {
      const deleted = await sql(
        'DELETE FROM comments WHERE id=? AND article=? AND (uid=? OR ?=1) RETURNING id',
        target,
        id,
        user.uid,
        Number(owner),
      ).first()
      if (deleted) return json({})
      const present = await sql(
        'SELECT id FROM comments WHERE id=? AND article=?',
        target,
        id,
      ).first()
      return present ? fail(403, '无权删除这条评论') : json({})
    }
    if (method === 'POST' && !target) {
      const { thread, block, start, quote, text } = await input()
      if (typeof text !== 'string' || !text.trim() || text.length > 500)
        return fail(400, '请填写 1 至 500 字的评论')
      const message = [user.uid, user.login, text.trim(), now]
      const key = crypto.randomUUID()
      if (thread !== undefined) {
        if (typeof thread !== 'string') return json({}, 400)
        const inserted = await sql(
          'INSERT INTO comments SELECT ?,article,thread,block,offset16,end16,quote,?,?,?,? FROM comments WHERE article=? AND thread=? LIMIT 1 RETURNING id',
          key,
          ...message,
          id,
          thread,
        ).first()
        if (!inserted) return fail(409, '讨论已删除，请重新划线')
        return json({ thread })
      }
      if (typeof block !== 'string' || !block.startsWith('p-')) return fail(409, '请选择正文段落')
      const original = note.lookup ? await note.lookup(block) : note.blocks?.get(block)
      if (
        !original ||
        !Number.isSafeInteger(start) ||
        start < 0 ||
        typeof quote !== 'string' ||
        !quote.trim() ||
        quote.length > 240 ||
        original.slice(start, start + quote.length) !== quote
      )
        return fail(409, '所选文字与原文不一致，请刷新后重新选择')
      const inserted = await sql(
        'INSERT INTO comments SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM comments WHERE article=? AND block=? AND offset16<? AND end16>?) RETURNING id',
        key,
        id,
        key,
        block,
        start,
        start + quote.length,
        quote,
        ...message,
        id,
        block,
        start + quote.length,
        start,
      ).first()
      if (!inserted) return fail(409, '此处已有划线，请打开原讨论回复')
      return json({ thread: key })
    }
    return json({}, 405)
  } catch (e) {
    return e instanceof SyntaxError ? fail(400, '请求格式错误') : fail(500, '服务暂不可用')
  }
}
