import { randomBytes, createCipheriv, pbkdf2Sync, createHmac } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { keyPattern } from './policy.mjs'

export const iterations = 600000
export function loadKeys(root) {
  const file = path.join(root, '.local/keys.json')
  function decode(raw) {
    try {
      const keys = JSON.parse(raw)
      if (
        !keys ||
        Array.isArray(keys) ||
        typeof keys !== 'object' ||
        Object.entries(keys).some(
          ([k, v]) => !keyPattern.test(k) || typeof v !== 'string' || !v.trim(),
        )
      )
        throw Error()
      return keys
    } catch {
      throw Error('请检查 .local/keys.json 或 WONDERLAND_KEYS 的 JSON 格式')
    }
  }
  return {
    ...(fs.existsSync(file) ? decode(fs.readFileSync(file, 'utf8')) : {}),
    ...decode(process.env.WONDERLAND_KEYS || '{}'),
  }
}
export function localWrite(root, name, contents) {
  const dir = path.join(root, '.local')
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, name)
  const tmp = file + '.' + randomBytes(8).toString('hex')
  fs.writeFileSync(tmp, contents, { mode: 0o600, flag: 'wx' })
  fs.renameSync(tmp, file)
}
export function routeSeed(root) {
  if (process.env.WONDERLAND_ROUTE_SEED) {
    if (process.env.WONDERLAND_ROUTE_SEED.length < 32)
      throw Error('WONDERLAND_ROUTE_SEED 至少需要 32 个字符')
    return process.env.WONDERLAND_ROUTE_SEED
  }
  const file = path.join(root, '.local/route-seed')
  if (!fs.existsSync(file)) localWrite(root, 'route-seed', randomBytes(32).toString('hex'))
  const seed = fs.readFileSync(file, 'utf8').trim()
  if (seed.length < 32) throw Error('本机分享链接种子已损坏')
  return seed
}
export function tokenFor(seed, id, access, listed) {
  return createHmac('sha256', seed)
    .update(JSON.stringify(['wl-v1', id, access, listed]))
    .digest('hex')
    .slice(0, 40)
}
export function encrypt(bundle, pass, token) {
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const key = pbkdf2Sync(pass, salt, iterations, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from('wonderland:v1:' + token))
  const data = Buffer.concat([
    cipher.update(JSON.stringify(bundle), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  key.fill(0)
  return {
    v: 1,
    mode: 'encrypted',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    data: data.toString('base64'),
  }
}
