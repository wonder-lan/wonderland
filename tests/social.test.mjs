import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { sqlite } from '../scripts/social.mjs'
import { handle, catalogOf } from '../worker/api.mjs'

const hash = (s) => createHash('sha256').update(s).digest('base64url')
const origin = 'https://site.example'
const catalog = catalogOf(
  [{ id: 'courses', groups: [{ notes: [{ id: 'note' }, { id: 'sealed', locked: true }] }] }],
  [{ id: 'note', blocks: [{ id: 'p-abc', text: '原文第一段🌟。' }] }],
)
const anchor = { block: 'p-abc', start: 0, quote: '原文', text: '第一条' }
function fixture(t) {
  const DB = sqlite()
  t.after(() => DB.close())
  const env = {
    DB,
    OWNER_GITHUB_ID: '42',
    SITE_URL: origin + '/wonderland/',
    GITHUB_CLIENT_ID: 'example',
    GITHUB_CLIENT_SECRET: 'fixture',
  }
  let now = Date.parse('2026-12-31T15:59:58Z')
  async function request(path, auth, method = 'GET', body, headers = {}, outbound) {
    return handle(
      new Request('https://api.example/api/' + path, {
        method,
        headers: {
          origin,
          'Content-Type': 'application/json',
          ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      env,
      catalog,
      { now, outbound },
    )
  }
  async function call(status, ...args) {
    const response = await request(...args)
    const value = await response.json()
    assert.equal(response.status, status, args[0] + ': ' + JSON.stringify(value))
    return value
  }
  async function login(id) {
    const proof = randomBytes(32).toString('base64url')
    const first = await request('auth/start?challenge=' + hash(proof))
    assert.equal(first.status, 302)
    const auth = new URL(first.headers.get('Location'))
    assert.equal(auth.origin, 'https://github.com')
    const params = auth.searchParams
    assert.equal(params.get('scope'), '')
    assert.equal(params.get('redirect_uri'), 'https://api.example/api/auth/callback')
    const cookie = first.headers.get('set-cookie').split(';')[0]
    const callback = 'auth/callback?code=sample&state=' + params.get('state')
    const challenges = []
    async function github(url, init) {
      if (url === 'https://github.com/login/oauth/access_token') {
        challenges.push(hash(init.body.get('code_verifier')))
        return Response.json({ access_token: 'fixture-access' })
      }
      assert.equal(init.headers.Authorization, 'Bearer fixture-access')
      return Response.json({ id, login: 'reader' + id })
    }
    const cb = (c) =>
      request(callback, null, 'GET', null, { cookie: c }, github).then((r) =>
        r.headers.get('Location'),
      )
    assert.equal(await cb(''), env.SITE_URL + '#wl-login=failed')
    const result = await cb(cookie)
    assert.deepEqual(challenges, [params.get('code_challenge')])
    assert.equal(await cb(cookie), env.SITE_URL + '#wl-login=failed')
    assert.ok(result.startsWith(env.SITE_URL + '#wl-login='))
    const ticket = new URL(result).hash.slice(10)
    await call(401, 'auth/exchange', null, 'POST', { ticket, proof: hash(proof) })
    const data = await call(200, 'auth/exchange', null, 'POST', { ticket, proof })
    assert.equal(data.user.owner, id === 42)
    assert.ok(!JSON.stringify(data).includes('fixture-access'))
    await call(401, 'auth/exchange', null, 'POST', { ticket, proof })
    return data.token
  }
  return { call, request, login, env, set: (s) => (now = Date.parse(s)) }
}
test('edge throttling skips preflight and rejects excess requests before writing views', async (t) => {
  const { call, request, env } = fixture(t)
  const keys = []
  env.API_LIMIT = {
    limit: async ({ key }) => {
      keys.push(key)
      return { success: keys.length > 1 }
    },
  }
  const headers = { 'CF-Connecting-IP': '192.0.2.8' }
  assert.equal((await request('articles/note/view', null, 'OPTIONS', null, headers)).status, 204)
  await call(429, 'articles/note/view', null, 'POST', { event: 'a'.repeat(36) }, headers)
  assert.equal((await call(200, 'articles/note', null, 'GET', null, headers)).views, 0)
  assert.deepEqual(keys, ['wonderland:192.0.2.8', 'wonderland:192.0.2.8'])
})
test('only exact shared packet URLs reach Worker assets and responses are not cached', async (t) => {
  const { env, request } = fixture(t)
  const file = 'f'.repeat(40) + '.json'
  const paths = []
  env.BUNDLES = {
    async fetch(req) {
      paths.push(new URL(req.url).pathname)
      return Response.json({ mode: 'encrypted' })
    },
  }
  const res = await request('bundles/' + file)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { mode: 'encrypted' })
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin)
  assert.match(res.headers.get('Cache-Control'), /no-store/)
  assert.equal((await request('bundles/')).status, 404)
  assert.equal((await request('bundles/index.json')).status, 404)
  assert.deepEqual(paths, ['/' + file])
})
test('browser-bound OAuth, separate sessions, logout and expiry', async (t) => {
  const { call, request, login, env, set } = fixture(t)
  const a = await login(1),
    b = await login(1)
  assert.notEqual(a, b)
  assert.equal(
    (await request('auth/me', a, 'GET', null, { origin: 'https://other.example' })).status,
    403,
  )
  await call(200, 'auth/logout', a, 'POST')
  assert.equal((await call(200, 'auth/me', a)).user, null)
  assert.equal((await call(200, 'auth/me', b)).user.login, 'reader1')
  set('2027-01-09')
  assert.equal((await call(200, 'auth/me', b)).user, null)
  delete env.GITHUB_CLIENT_SECRET
  assert.equal((await call(200, 'auth/me')).ready, false)
  await call(503, 'auth/start')
})
test('account likes and public annotations sync, owner moderation, private notes', async (t) => {
  const { call, login } = fixture(t)
  const a = await login(1),
    b = await login(1),
    c = await login(2),
    owner = await login(42)
  const page = 'articles/note',
    comments = page + '/comments'
  await call(401, comments, null, 'POST', anchor)
  await call(401, page + '/like', null, 'PUT', { liked: true })
  for (const token of [a, b, c]) await call(200, page + '/like', token, 'PUT', { liked: true })
  assert.equal((await call(200, page, b)).total, 2)
  assert.equal((await call(200, page, b)).liked, true)
  await call(200, page + '/like', a, 'PUT', { liked: false })
  assert.equal((await call(200, page, b)).liked, false)
  assert.equal((await call(200, page)).total, 1)
  await call(409, comments, a, 'POST', { ...anchor, quote: '无效片段' })
  const { thread } = await call(200, comments, a, 'POST', anchor)
  await call(409, comments, b, 'POST', anchor)
  await call(200, comments, c, 'POST', { thread, text: 'reply' })
  await call(200, comments, a, 'POST', { ...anchor, start: 2, quote: '第一段🌟' })
  const data = await call(200, page, b)
  assert.equal(data.threads.length, 2)
  const [first, reply] = data.threads[1].messages
  assert.ok(first.canDelete && !reply.canDelete)
  assert.equal(first.author, 'reader1')
  assert.equal((await call(200, page)).threads[1].messages[0].canDelete, false)
  await call(403, comments + '/' + reply.id, a, 'DELETE')
  await call(200, comments + '/' + first.id, b, 'DELETE')
  await call(200, comments + '/' + first.id, b, 'DELETE')
  assert.equal((await call(200, page)).threads[1].messages.length, 1)
  await call(200, comments + '/' + reply.id, owner, 'DELETE')
  assert.equal((await call(200, page)).threads.length, 1)
  await call(409, comments, c, 'POST', { thread, text: 'reply' })
  await call(403, 'articles/sealed/comments', a, 'POST', anchor)
  await call(404, 'articles/hidden', owner)
})
test('public per-note PV, owner-only calendar totals, Shanghai rollover, idempotent events', async (t) => {
  const { call, request, login, set } = fixture(t)
  const a = await login(1),
    owner = await login(42)
  const stats = 'admin/stats?unit='
  for (const unit of ['day', 'month', 'year']) {
    await call(401, stats + unit)
    await call(403, stats + unit, a)
  }
  const view = (who, id = 'note', event = crypto.randomUUID()) =>
    call(200, 'articles/' + id + '/view', who, 'POST', { event })
  const id = crypto.randomUUID()
  await view(null, 'note', id)
  await view(null, 'note', id)
  await view(owner)
  await view(null, '@home')
  set('2026-12-31T16:00:01Z')
  await view(a)
  await view(null, '@courses')
  await view(a, 'sealed')
  assert.equal((await call(200, 'articles/note')).views, 2)
  assert.equal((await call(200, 'articles/sealed')).views, 1)
  for (const [unit, n] of [
    ['day', 14],
    ['month', 12],
    ['year', 5],
  ]) {
    const res = await request(stats + unit, owner)
    assert.match(res.headers.get('cache-control'), /no-store/)
    const { points, today } = await res.json()
    assert.equal(today, '2027-01-01')
    assert.equal(points.length, n)
    assert.deepEqual(
      points.slice(-3).map((p) => [p.views, p.reads]),
      [
        [0, 0],
        [2, 1],
        [3, 2],
      ],
    )
  }
  assert.equal((await call(200, stats + 'month&end=2026-12-31', owner)).points.at(-1).views, 2)
  await call(400, stats + 'year&end=2026-02-30', owner)
  await call(400, stats + 'week', owner)
})
test('new highlights fetch only the quoted article and replies reuse their thread', async (t) => {
  const { login, call } = fixture(t)
  const reader = await login(83)
  const note = catalog.get('note')
  const lookups = []
  note.lookup = async (id) => {
    lookups.push(id)
    return note.blocks.get(id)
  }
  t.after(() => delete note.lookup)
  const endpoint = 'articles/note/comments'
  await call(401, endpoint, null, 'POST', anchor)
  await call(409, endpoint, reader, 'POST', { ...anchor, block: undefined })
  const { thread } = await call(200, endpoint, reader, 'POST', anchor)
  await call(200, endpoint, reader, 'POST', { thread, text: '回复' })
  assert.deepEqual(lookups, ['p-abc'])
})
