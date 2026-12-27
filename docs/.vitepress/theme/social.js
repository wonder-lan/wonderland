import { reactive, watch, onMounted, onUnmounted } from 'vue'
const endpoint = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')
const key = 'wonderland:session:v3:' + import.meta.env.BASE_URL + ':' + endpoint
const flow = key + ':login'
export const account = reactive({
  user: null,
  ready: false,
  loaded: false,
  online: false,
  error: '',
  open: false,
})
let token = ''
function forget() {
  token = ''
  account.user = null
  try {
    sessionStorage.removeItem(key)
  } catch {}
}
export async function api(path, method = 'GET', payload) {
  const sent = token
  const headers = {}
  if (sent) headers.Authorization = 'Bearer ' + sent
  if (payload) headers['Content-Type'] = 'application/json'
  let response, data
  try {
    if (!endpoint && location.hostname !== '127.0.0.1') throw Error()
    response = await fetch(endpoint + '/api/' + path, {
      method,
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(9000),
    })
    data = await response.json()
  } catch {
    throw Error('暂时无法连接同步服务')
  }
  if (response.status === 401 && sent && sent === token) forget()
  if (!response.ok) throw Error(data.error || '请求未完成，请重试')
  return data
}
const base64 = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
export async function login() {
  if (!account.ready) {
    account.open = true
    return
  }
  try {
    const proof = base64(crypto.getRandomValues(new Uint8Array(32)))
    const challenge = base64(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof))),
    )
    sessionStorage.setItem(flow, JSON.stringify({ proof, back: location.href }))
    location.assign(endpoint + '/api/auth/start?challenge=' + challenge)
  } catch {
    account.error = '请启用浏览器会话存储，并使用 HTTPS 或本机地址。'
    account.open = true
  }
}
export async function initialize() {
  account.error = ''
  try {
    try {
      token = sessionStorage.getItem(key) || ''
    } catch {}
    if (location.hash.startsWith('#wl-login=')) {
      const ticket = location.hash.slice(10)
      history.replaceState(history.state, '', location.pathname)
      const saved = JSON.parse(sessionStorage.getItem(flow) || 'null')
      sessionStorage.removeItem(flow)
      if (!saved || ticket === 'failed') throw Error('授权已取消或超时，请重试。')
      const result = await api('auth/exchange', 'POST', { ticket, proof: saved.proof })
      sessionStorage.setItem(key, result.token)
      const back = new URL(saved.back)
      if (
        back.origin === location.origin &&
        (back.pathname !== location.pathname || back.search !== location.search)
      ) {
        location.replace(saved.back)
        return
      }
      if (back.origin === location.origin && back.hash) location.hash = back.hash
      token = result.token
    }
    const { ready, user } = await api('auth/me')
    if (!user) forget()
    Object.assign(account, { ready, user, online: true })
  } catch (e) {
    account.online = false
    account.error = e.message
    if (e.message !== '暂时无法连接同步服务') account.open = true
  }
  account.loaded = true
}
export async function logout() {
  try {
    await api('auth/logout', 'POST')
    forget()
    account.open = false
  } catch (e) {
    account.error = e.message
  }
}
export function track(page, after) {
  let timer, stop
  onMounted(() => {
    stop = watch(
      [page, () => account.loaded],
      ([id, loaded], _, cleanup) => {
        if (!loaded || !id || account.user?.owner) return
        const event = crypto.randomUUID()
        let active = true,
          done = false,
          attempts = 0
        function schedule() {
          clearTimeout(timer)
          if (!document.hidden && !done && active && attempts < 3)
            timer = setTimeout(record, 2000 * (attempts + 1))
        }
        async function record() {
          done = true
          attempts++
          try {
            await api('articles/' + id + '/view', 'POST', { event })
            if (active) after?.()
          } catch {
            done = false
            schedule()
          }
        }
        schedule()
        document.addEventListener('visibilitychange', schedule)
        cleanup(() => {
          active = false
          clearTimeout(timer)
          document.removeEventListener('visibilitychange', schedule)
        })
      },
      { immediate: true },
    )
  })
  onUnmounted(() => stop?.())
}
