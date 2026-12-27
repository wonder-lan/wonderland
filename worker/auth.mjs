// GitHub credentials stay on this server. The two browser origins never need third-party cookies.
function base64(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
const random = () => base64(crypto.getRandomValues(new Uint8Array(32)))
const hash = async (s) =>
  base64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
const valid = (s) => typeof s === 'string' && /^[\w-]{43}$/.test(s)
export function identity(row, env) {
  return row ? { login: row.login, owner: row.uid === String(env.OWNER_GITHUB_ID) } : null
}
export async function session(request, sql, now) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]
  if (!token) return null
  return sql('SELECT * FROM sessions WHERE digest=? AND expires>?', await hash(token), now).first()
}
export async function authenticate({ request, url, env, sql, now, json, input, user, outbound }) {
  const ready = !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET)
  const path = url.pathname
  if (path === '/api/auth/me' && request.method === 'GET')
    return json({ ready, user: identity(user, env) })
  if (path === '/api/auth/logout' && request.method === 'POST') {
    if (user) await sql('DELETE FROM sessions WHERE digest=?', user.digest).run()
    return json({})
  }
  if (!ready) return json({ error: '尚未配置 GitHub 登录' }, 503)
  const redirect_uri = url.origin + '/api/auth/callback'
  const client_id = env.GITHUB_CLIENT_ID
  const cookie = (value, age) =>
    'wl_oauth=' +
    value +
    '; HttpOnly; SameSite=Lax; Path=/api/auth/callback; Max-Age=' +
    age +
    (url.protocol === 'https:' ? '; Secure' : '')
  function redirect(location, value = '') {
    return new Response(null, {
      status: 302,
      headers: {
        Location: location,
        'Set-Cookie': cookie(value, value ? 600 : 0),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    })
  }
  if (path === '/api/auth/start' && request.method === 'GET') {
    const challenge = url.searchParams.get('challenge')
    if (!valid(challenge)) return json({}, 400)
    const state = random(),
      browser = random(),
      verifier = random()
    await env.DB.batch([
      sql('DELETE FROM oauth WHERE expires<=?', now),
      sql('DELETE FROM tickets WHERE expires<=?', now),
      sql('DELETE FROM sessions WHERE expires<=?', now),
      sql(
        'INSERT INTO oauth VALUES (?,?,?,?,?)',
        await hash(state),
        await hash(browser),
        challenge,
        verifier,
        now + 600000,
      ),
    ])
    const args = new URLSearchParams({
      client_id,
      redirect_uri,
      state,
      scope: '',
      code_challenge: await hash(verifier),
      code_challenge_method: 'S256',
    })
    return redirect('https://github.com/login/oauth/authorize?' + args, browser)
  }
  if (path === '/api/auth/callback' && request.method === 'GET') {
    const finish = (ticket) => redirect(env.SITE_URL + '#wl-login=' + ticket)
    const state = url.searchParams.get('state'),
      code = url.searchParams.get('code')
    const browser = request.headers
      .get('Cookie')
      ?.match(/(?:^|;\s*)wl_oauth=([\w-]{43})(?:;|$)/)?.[1]
    if (!valid(state) || !browser) return finish('failed')
    const flow = await sql(
      'DELETE FROM oauth WHERE state=? AND browser=? AND expires>? RETURNING challenge,verifier',
      await hash(state),
      await hash(browser),
      now,
    ).first()
    if (!flow || !code) return finish('failed')
    try {
      const token = await outbound('https://github.com/login/oauth/access_token', {
        method: 'POST',
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'wonderland',
        },
        body: new URLSearchParams({
          client_id,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri,
          code_verifier: flow.verifier,
        }),
      })
      if (!token.ok) return finish('failed')
      const { access_token } = await token.json()
      if (!access_token) return finish('failed')
      const profile = await outbound('https://api.github.com/user', {
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + access_token,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'wonderland',
        },
      })
      if (!profile.ok) return finish('failed')
      const { id, login } = await profile.json()
      if (!Number.isSafeInteger(id) || id < 1 || !login) return finish('failed')
      const ticket = random()
      await sql(
        'INSERT INTO tickets VALUES (?,?,?,?,?)',
        await hash(ticket),
        flow.challenge,
        String(id),
        login,
        now + 90000,
      ).run()
      return finish(ticket)
    } catch {
      return finish('failed')
    }
  }
  if (path === '/api/auth/exchange' && request.method === 'POST') {
    const { ticket, proof } = await input()
    if (!valid(ticket) || !valid(proof)) return json({}, 400)
    const row = await sql(
      'DELETE FROM tickets WHERE digest=? AND challenge=? AND expires>? RETURNING uid,login',
      await hash(ticket),
      await hash(proof),
      now,
    ).first()
    if (!row) return json({}, 401)
    const token = random()
    await sql(
      'INSERT INTO sessions VALUES (?,?,?,?)',
      await hash(token),
      row.uid,
      row.login,
      now + 7 * 86400000,
    ).run()
    return json({ token, user: identity(row, env) })
  }
  return json({}, 404)
}
