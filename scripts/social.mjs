import { existsSync, mkdirSync, readFileSync, chmodSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { handle, catalogOf } from '../worker/api.mjs'

export function sqlite(file = ':memory:') {
  const db = new DatabaseSync(file)
  if (file !== ':memory:') chmodSync(file, 0o600)
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'))
  return {
    prepare(sql) {
      const statement = db.prepare(sql)
      return {
        bind: (...params) => ({
          first: () => statement.get(...params) ?? null,
          run: () => statement.run(...params),
          all: () => ({ results: statement.all(...params) }),
        }),
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const result = statements.map((s) => s.all())
        db.exec('COMMIT')
        return result
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    close: () => db.close(),
  }
}

export function localApi(port, folder = process.env.WONDERLAND_TEST_DIR || resolve('.local')) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const DB = sqlite(resolve(folder, 'wonderland.sqlite'))
  const origin = 'http://127.0.0.1:' + port
  const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
  const file = resolve(folder, 'oauth.json')
  const generated = 'docs/.vitepress/theme/generated/'
  return async function api(req, res, next) {
    if (!req.url.startsWith('/api/')) return next()
    if (req.headers.host !== new URL(origin).host || req.socket.remoteAddress !== '127.0.0.1') {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      const config = existsSync(file) ? read(file) : {}
      const env = {
        DB,
        SITE_URL: origin + (process.env.SITE_BASE || '/'),
        OWNER_GITHUB_ID: process.env.OWNER_GITHUB_ID || '114327776',
        GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || config.clientId,
        GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || config.secret,
      }
      const notes = catalogOf(read(generated + 'catalog.json'), read(generated + 'search.json'))
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 4096) {
          res.writeHead(413)
          res.end()
          return
        }
      }
      const request = new Request(origin + req.url, {
        method: req.method,
        headers: req.headers,
        body: body || undefined,
      })
      const result = await handle(request, env, notes)
      res.writeHead(result.status, Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
    } catch {
      res.writeHead(503, { 'Cache-Control': 'no-store' })
      res.end()
    }
  }
}
