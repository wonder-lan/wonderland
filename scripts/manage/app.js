const $ = (key) => document.getElementById(key)
let state,
  selected,
  type = 'project',
  access = '',
  listing = '',
  preview = false
const label = (p) =>
  !p.access || p.access === 'omit'
    ? '不发布'
    : p.access === 'encrypted'
      ? p.listed
        ? '加密'
        : '加密 · 隐藏'
      : p.listed
        ? '公开'
        : '仅链接'
async function api(data, url = '/settings') {
  const res = await fetch(url, {
    method: data ? 'POST' : 'GET',
    headers: { 'X-Wonderland-Editor': 'local', 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  const value = await res.json()
  if (!res.ok) throw Error(value.error || '加载失败，请刷新页面。')
  return value
}
function status(text = '', error = false) {
  $('status').textContent = text
  $('status').className = error ? 'error' : ''
}
function list() {
  document
    .querySelectorAll('[data-type]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === type))
  const q = $('filter').value.toLowerCase().trim()
  const rows = state.scopes.filter(
    (s) =>
      (s.type === type || (type === 'project' && s.type === 'root')) &&
      (s.name + s.label).toLowerCase().includes(q),
  )
  $('list').replaceChildren()
  for (const row of rows) {
    const b = document.createElement('button')
    const title = document.createElement('span')
    title.textContent =
      (row.name.startsWith('private/') && row.type !== 'root' ? '私有 · ' : '') + row.label
    const meta = document.createElement('small')
    meta.textContent = label(row.policy)
    b.append(title, meta)
    b.title = row.name
    b.setAttribute('aria-pressed', row === selected)
    b.onclick = () => select(row)
    $('list').append(b)
  }
  if (!rows.length) $('list').textContent = '暂无匹配项'
  return rows
}
function select(row) {
  selected = row
  list()
  $('editor').hidden = !row
  $('password').value = $('again').value = $('ref').value = ''
  $('name').textContent = row?.label || '未找到资料'
  $('effective').textContent = row ? label(row.policy) : ''
  $('path').textContent = row?.name || ''
  status()
  if (!row) return
  access = row.own.access || ''
  listing = row.own.listed === undefined ? '' : row.own.listed ? 'yes' : 'no'
  $('key').replaceChildren(
    new Option('继承上级口令' + (row.parent.keyRef ? ' · ' + row.parent.keyRef : ''), ''),
    ...state.keys.map((k) => new Option(k, k)),
    new Option('＋ 新建本机口令', '+'),
  )
  $('key').value = row.own.keyRef || ''
  $('override').checked = !!row.own.allowPublishOverride
  $('share').hidden = !row.url
  $('visit').href = row.url || ''
  $('url').textContent = row.url || ''
  render()
}
function render() {
  if (!selected) return
  status()
  preview = false
  $('confirmed').checked = false
  $('save').textContent = '预览变更 →'
  $('diff').hidden = true
  for (const [key, current] of [
    ['access', access],
    ['listing', listing],
  ])
    $(key)
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === current))
  const mode = access || selected.parent.access
  const visible = listing ? listing === 'yes' : selected.parent.listed
  const locked = mode === 'encrypted'
  const omitted = selected.parent.access === 'omit' || mode === 'omit' || selected.draft
  $('keybox').hidden = !locked || omitted
  $('newkey').hidden = $('key').value !== '+'
  $('visibility').hidden = omitted
  $('override-row').hidden =
    omitted ||
    !(
      (selected.parent.access === 'encrypted' && mode === 'public') ||
      (!selected.parent.listed && visible)
    )
  $('hint').textContent = selected.draft
    ? '草稿不会发布。需先修改文章头的 draft 字段。'
    : selected.parent.access === 'omit'
      ? '上级已设置为不发布，整个范围均不会生成。'
      : omitted
        ? '不生成页面、索引或图片。'
        : !mode
          ? '尚未指定阅读方式，下级没有指定时不发布。'
          : (visible ? '目录显示标题。' : '标题不进入目录和搜索，仅通过链接访问。') +
            (locked
              ? '正文和配图一起加密。关闭站内检索与划线评论。'
              : visible
                ? '正文和图片公开，允许搜索和划线评论。'
                : '任何拿到链接的人都能直接阅读。')
}
function request() {
  const value = {
    name: selected.name,
    revision: state.revision,
    access,
    listed: listing ? listing === 'yes' : null,
    override: !$('override-row').hidden && $('override').checked,
    preview: !preview,
    confirmed: $('confirmed').checked,
  }
  if (!$('keybox').hidden) {
    value.keyRef = $('key').value
    if (value.keyRef === '+') {
      value.keyRef = $('ref').value.trim()
      value.password = $('password').value
      if (!value.keyRef || !value.password) throw Error('请填写口令名称与口令。')
      if (value.password !== $('again').value) throw Error('两次输入的口令不一致。')
    }
  }
  return value
}
$('editor').onsubmit = async (e) => {
  e.preventDefault()
  if ($('save').disabled) return
  $('save').disabled = true
  try {
    const data = request()
    status('正在检查发布范围和图片…')
    const result = await api(data)
    if (data.preview) {
      $('changes').replaceChildren()
      for (const item of result.changes) {
        const p = document.createElement('p')
        p.textContent = item.label + ' → ' + label(item.policy)
        $('changes').append(p)
      }
      if (!result.changes.length)
        $('changes').textContent = '当前没有文章改变发布状态。显式设置的子项仍按原规则处理。'
      $('confirm-row').hidden = !result.exposing
      $('diff').hidden = false
      preview = true
      $('save').textContent = '保存到本机'
      status('请核对变更后再保存。')
    } else {
      state = result
      select(state.scopes.find((s) => s.name === data.name))
      status('已保存并重新生成本地内容。')
    }
  } catch (error) {
    status(error.message, true)
  } finally {
    $('save').disabled = false
  }
}
for (const key of ['access', 'listing'])
  $(key).onclick = (e) => {
    if (!e.target.matches('button')) return
    if (key === 'access') access = e.target.dataset.v
    else listing = e.target.dataset.v
    render()
  }
$('filter').oninput = () => list()
$('reset').onclick = () => select(selected)
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(selected.url)
    status('已复制本机链接。')
  } catch {
    status('请选中链接手动复制。', true)
  }
}
for (const id of ['key', 'password', 'again', 'ref', 'override']) $(id).oninput = render
document.querySelectorAll('[data-type]').forEach(
  (b) =>
    (b.onclick = () => {
      if (!state) return
      type = b.dataset.type
      $('filter').value = ''
      const rows = list()
      select(rows.find((r) => r.type === type) || rows[0])
    }),
)
api()
  .then((data) => {
    state = data
    $('site').href = state.site + '/'
    $('callback').textContent = new URL(state.site).origin + '/api/auth/callback'
    $('configured').textContent = state.oauthConfigured ? '已配置' : '待配置'
    if (location.hash === '#github') $('github').open = true
    select(state.scopes.find((s) => s.type === 'project') || state.scopes[0])
  })
  .catch((e) => status(e.message, true))
$('credentials').onsubmit = async (e) => {
  e.preventDefault()
  try {
    await api(
      { clientId: $('client-id').value.trim(), secret: $('client-secret').value.trim() },
      '/oauth',
    )
    $('credentials').reset()
    $('configured').textContent = '已配置'
    $('oauth-status').textContent = '已保存。刷新站点后可使用 GitHub 登录。'
  } catch (e) {
    $('oauth-status').textContent = e.message
  }
}
