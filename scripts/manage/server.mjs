// Loopback-only editor. The static site does not contain this UI or its write endpoints.
import { createServer } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
import { parseDocument } from 'yaml'
import { plan, collect } from '../content.mjs'
import { scan, frontmatter, keyPattern } from '../policy.mjs'
import { loadKeys, localWrite } from '../envelope.mjs'

const editorFiles = {
  '/b612.svg': ['../../docs/.vitepress/theme/art/b612.svg', 'image/svg+xml'],
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
}
export function snapshot(root, site) {
  const { scopes } = scan(root)
  const version = createHash('sha256')
  for (const s of scopes) {
    const file = path.join(root, s.name)
    version.update(s.name)
    if (fs.existsSync(file)) version.update(fs.readFileSync(file))
  }

  let report
  try {
    report = JSON.parse(fs.readFileSync(path.join(root, '.local/publish-report.json'), 'utf8'))
  } catch {
    report = []
  }
  const published = new Map(report.map((row) => [row.name, row]))
  for (const scope of scopes) {
    const old = published.get(scope.name)
    if (old?.url && JSON.stringify(scope.policy) === JSON.stringify(old.policy))
      scope.url = site + old.url
  }
  return {
    scopes,
    site,
    oauthConfigured:
      fs.existsSync(path.join(root, '.local/oauth.json')) ||
      !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    revision: version.digest('hex'),
    keys: Object.keys(loadKeys(root)).sort(),
  }
}
function updateSource(file, own) {
  const original = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const match = file.endsWith('.md') ? frontmatter(original) : null
  if (!match && !file.endsWith('.yml')) throw Error('文件头格式错误')
  const yaml = parseDocument(match ? match[1] : original)
  const fields = ['access', 'listed', 'keyRef', 'allowPublishOverride']
  for (const field of fields) if (yaml.has(field)) yaml.delete(field)
  for (const [key, value] of Object.entries(own)) yaml.set(key, value)
  const serialized = yaml.contents ? yaml.toString() : '{}\n'
  const br = original.includes('\r\n') ? '\r\n' : '\n'
  const body = match
    ? '---' + br + serialized.replaceAll('\n', br) + '---' + br + match[2]
    : serialized
  const tmp = file + '.' + randomBytes(6).toString('hex') + '.tmp'
  fs.writeFileSync(tmp, body, {
    flag: 'wx',
    mode: fs.existsSync(file) ? fs.statSync(file).mode : 0o600,
  })
  fs.renameSync(tmp, file)
}
export function apply(root, site, request) {
  const state = snapshot(root, site)
  if (request.revision !== state.revision) throw Error('配置已更新，请刷新后重试。')
  const row = state.scopes.find((s) => s.name === request.name)
  if (!row) throw Error('无法定位范围。')
  const own = {}
  if (request.access) own.access = request.access
  if (typeof request.listed === 'boolean') own.listed = request.listed
  if (request.keyRef) own.keyRef = request.keyRef
  if (request.override === true) own.allowPublishOverride = true
  if (own.access && !['public', 'omit', 'encrypted'].includes(own.access))
    throw Error('未知的发布方式。')
  const keys = loadKeys(root)
  let local
  if (request.password) {
    const key = own.keyRef
    if (!keyPattern.test(key || '') || Object.hasOwn(keys, key))
      throw Error('请为新口令指定独立且未使用的名称。')
    if (typeof request.password !== 'string' || request.password.trim().length < 12)
      throw Error('请使用至少 12 个字符的独立强口令。')
    const file = path.join(root, '.local/keys.json')
    local = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
    keys[key] = local[key] = request.password
  }
  const { scopes } = plan(root, { name: row.name, own }, keys)
  const previous = new Map(state.scopes.map((x) => [x.name, x.policy]))
  const changes = scopes.filter(
    (s) => s.type === 'file' && JSON.stringify(s.policy) !== JSON.stringify(previous.get(s.name)),
  )
  const exposing = changes.some(({ name, policy: p }) => {
    const old = previous.get(name)
    return (
      p.access &&
      p.access !== 'omit' &&
      ((old.access !== 'public' && p.access === 'public') || (!old.listed && p.listed))
    )
  })
  if (request.preview === true)
    return { changes: changes.map((s) => ({ label: s.label, policy: s.policy })), exposing }
  if (exposing && !request.confirmed) throw Error('该设置将扩大可见范围，请核对受影响的文件。')
  if (request.preview !== false) throw Error('请先预览变更。')
  if (local) localWrite(root, 'keys.json', JSON.stringify(local, null, 2))
  updateSource(path.join(root, row.name), own)
  collect(root)
  return snapshot(root, site)
}
export function manage({
  root = process.cwd(),
  port = Number(process.env.MANAGE_PORT || 5180),
  site = 'http://127.0.0.1:5173',
} = {}) {
  const host = '127.0.0.1:' + port
  const origin = 'http://' + host
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    function json(code, body) {
      res.writeHead(code, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.headers.host !== host || req.socket.remoteAddress !== '127.0.0.1') return json(403, {})
    if (req.method === 'GET' && Object.hasOwn(editorFiles, req.url)) {
      const [file, mime] = editorFiles[req.url]
      res.writeHead(200, { 'Content-Type': mime + ';charset=utf-8' })
      res.end(fs.readFileSync(new URL(file, import.meta.url)))
      return
    }
    if (
      !['/settings', '/oauth'].includes(req.url) ||
      req.headers['x-wonderland-editor'] !== 'local'
    )
      return json(404, {})
    try {
      if (req.method === 'GET') return json(200, snapshot(root, site))
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['content-type'] !== 'application/json'
      )
        return json(403, {})
      let text = ''
      req.setEncoding('utf8')
      for await (const body of req) {
        text += body
        if (text.length > 8192) return json(413, {})
      }
      let request
      try {
        request = JSON.parse(text)
      } catch {
        return json(400, { error: '请求格式不正确' })
      }
      if (req.url === '/oauth') {
        const { clientId, secret } = request
        if (
          !/^[A-Za-z0-9_-]{8,128}$/.test(clientId || '') ||
          !/^[A-Za-z0-9_-]{20,256}$/.test(secret || '')
        )
          return json(400, { error: '请检查 GitHub OAuth 应用凭据格式' })
        localWrite(root, 'oauth.json', JSON.stringify({ clientId, secret }))
        return json(200, { ok: true })
      }
      json(200, apply(root, site, request))
    } catch (err) {
      json(400, { error: err.message })
    }
  })
  server.on('error', (err) =>
    console.error('无法启动发布面板', err.code, '可使用 MANAGE_PORT 更改端口。'),
  )
  server.listen(port, '127.0.0.1', () => console.log('  本机发布设置  ' + origin + '/'))
  return server
}
