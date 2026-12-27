import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { plan } from './content.mjs'
import { safe, verify, restore, offload, inventory } from './archive.mjs'
import { localWrite } from './envelope.mjs'
import { isDeepStrictEqual as equal } from 'node:util'

const vault = 'wonder-lan/wonderland-notes'
const web = 'wonder-lan/wonder-lan.github.io'
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const check = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const sortFiles = (files) => files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
const byPath = (files) => new Map(files.map((f) => [f.name, f]))
const blob = (b) =>
  createHash('sha1')
    .update('blob ' + b.length + '\0')
    .update(b)
    .digest('hex')
const encode = (data) => Buffer.from(JSON.stringify(data, null, 2) + '\n')
const run = (args, input) =>
  execFileSync('gh', args, {
    input,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
function api(endpoint, body, method = 'POST') {
  return JSON.parse(
    run(
      ['api', endpoint, ...(body ? ['--method', method, '--input', '-'] : [])],
      body ? JSON.stringify(body) : undefined,
    ),
  )
}
const raw = (repo, name, sha) =>
  run([
    'api',
    'repos/' + repo + '/contents/' + name + '?ref=' + sha,
    '-H',
    'Accept: application/vnd.github.raw+json',
  ])
function checkPrivate() {
  const r = api('repos/' + vault)
  check(r.private && r.full_name === vault && r.default_branch === 'main', '私有仓库状态异常')
}
const head = () => api('repos/' + vault + '/git/ref/heads/main').object.sha
function indexAt(sha) {
  const index = JSON.parse(raw(vault, 'archive.json', sha))
  check(index.version === 1 && index.notes && Array.isArray(index.files), '远端缺少单篇附件索引')
  return index
}
export function pick(index, selector) {
  const key = selector
    .trim()
    .replace(/^content\//, '')
    .replace(/\.md$/, '')
  check(key, '请指定要编辑的笔记')
  const rows = Object.entries(index.notes)
  const exact = rows.filter(
    ([f, n]) => f === 'content/' + key + '.md' || n.id === key || n.title === key,
  )
  const matches = exact.length ? exact : rows.filter(([f]) => f.endsWith('/' + key + '.md'))
  check(
    matches.length === 1,
    matches.length ? '名称重复，请给出含分区的路径' : '找不到这篇笔记，请运行 ./start.sh list',
  )
  const [name, note] = matches[0]
  const names = new Set([name, ...note.assets])
  const files = index.files.filter((f) => names.has(f.name))
  check(
    files.length === names.size &&
      files.every(
        (f) => f.name === name || path.dirname(f.name) === path.dirname(name) + '/assets',
      ),
    '附件清单不匹配',
  )
  return { version: 1, files, notes: { [name]: note } }
}
function treeAt(sha) {
  const tree = api('repos/' + vault + '/git/trees/' + sha + '?recursive=1')
  check(!tree.truncated && tree.sha === sha, '远端目录不完整')
  return tree
}
export function merge(base, local, selected, withdrawn = []) {
  const old = byPath(base.files),
    changes = byPath(local.files)
  const touched = new Set([...Object.keys(local.notes), ...withdrawn])
  const notes = { ...base.notes }
  const inUse = new Set()
  for (const [name, n] of Object.entries(notes)) {
    if (touched.has(name)) {
      check(selected.includes(name), '存在同名远端笔记，请先按需拉取：' + name)
      delete notes[name]
    } else for (const file of n.assets) inUse.add(file)
  }
  for (const f of inUse)
    if (changes.has(f))
      check(equal(changes.get(f), old.get(f)), '该附件被未拉取的笔记共用，请将新附件改名：' + f)
  Object.assign(notes, local.notes)
  const required = new Set()
  const ids = new Set()
  for (const [f, n] of Object.entries(notes)) {
    check(!ids.has(n.id), '笔记 id 重复：' + n.id)
    ids.add(n.id)
    required.add(f)
    for (const file of n.assets) required.add(file)
  }
  const files = sortFiles(
    [...required].map((f) => {
      const row = changes.get(f) || old.get(f)
      check(row, '缺少附件 ' + f)
      return row
    }),
  )
  return { version: 1, files, notes }
}
const checkedOut = () =>
  fs.existsSync('.local/selected.json') ? read('.local/selected.json') : { names: [] }
function opened() {
  const saved = checkedOut()
  if (fs.existsSync('.local/notes-state.json') && read('.local/notes-state.json').cold)
    return { names: [] }
  return saved
}
function choose(dir, selector, sha) {
  const index = indexAt(sha)
  const selection = pick(index, selector)
  const file = Object.keys(selection.notes)[0]
  const previous = opened()
  check(!previous.names.length || previous.commit === sha, '远端版本已变化，请先处理本地编辑')
  const names = new Set(selection.files.map((f) => f.name))
  for (const name of names) safe(process.cwd(), name)
  const tree = treeAt(sha)
  tree.tree = tree.tree.filter((t) => names.has(t.path))
  check(tree.tree.length === names.size, '远端缺少部分文件')
  fs.writeFileSync(path.join(dir, 'archive.json'), encode(selection))
  fs.writeFileSync(path.join(dir, '.git/archive-tree.json'), JSON.stringify(tree))
  console.log(
    '拉取 ' +
      file +
      ' 和 ' +
      (names.size - 1) +
      ' 个附件，共 ' +
      (selection.files.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(2) +
      ' MiB',
  )
}
function finishPull(dir, sha) {
  const selection = read(path.join(dir, 'archive.json'))
  const previous = opened()
  // Do not populate a full Git index, which can trigger extra blob downloads.
  const tree = read(path.join(dir, '.git/archive-tree.json'))
  for (const { path: name, sha: id, size } of tree.tree) {
    const file = safe(dir, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const bytes = execFileSync('git', ['-C', dir, 'cat-file', 'blob', id], {
      maxBuffer: size + 65536,
    })
    fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 })
  }
  restore(process.cwd(), dir, sha)
  const names = [...new Set([...previous.names, ...Object.keys(selection.notes)])]
  localWrite(process.cwd(), 'selected.json', JSON.stringify({ commit: sha, names }))
  console.log('可编辑 ' + Object.keys(selection.notes)[0])
}
function newNote(input, title) {
  const name = 'content/' + input.replace(/^content\//, '').replace(/\.md$/, '') + '.md'
  const dest = safe(process.cwd(), name)
  const [, section, group, ...parts] = name.slice(0, -3).split('/')
  check(
    read('content/catalog.json')
      .find((c) => c.id === section)
      ?.groups.some((g) => g.id === group),
    '请指定已有分区和课程目录',
  )
  check(
    parts.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)),
    '文件名请用小写字母、数字和连字符',
  )
  const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(
    dest,
    '---\nid: ' +
      [section, group, ...parts].join('-') +
      '\ntitle: ' +
      JSON.stringify(title || parts.at(-1)) +
      '\nupdated: "' +
      date +
      '"\ndraft: true\n---\n\n',
    { flag: 'wx' },
  )
  console.log('已在本机创建 ' + name + '。写好后请移除 draft: true。')
}

export function guardScopes(index, scopes, selected) {
  for (const name of Object.keys(index.notes)) {
    if (selected.includes(name)) continue
    const affected = scopes.find(
      (s) =>
        s.type !== 'file' &&
        name.startsWith(path.dirname(s.name) + '/') &&
        (s.policy.access !== 'public' || !s.policy.listed),
    )
    check(!affected, '目录可见性变更影响尚未拉取的笔记，请先拉取 ' + name)
  }
}
function verifyTree(tree, manifest, dir) {
  const remote = new Map(tree.tree.filter((t) => t.type !== 'tree').map((t) => [t.path, t]))
  const checkFile = (name, bytes) =>
    check(
      remote.get(name)?.sha === blob(bytes) && remote.get(name)?.mode === '100644',
      '远端校验失败 ' + name,
    )
  checkFile('archive.json', encode(manifest))
  for (const f of manifest.files)
    check(remote.get(f.name)?.size === f.size, '远端缺少文件 ' + f.name)
  for (const f of verify(dir)) checkFile(f.name, fs.readFileSync(safe(dir, f.name)))
}
function changeSet(base, merged, local, dir, site, tree) {
  const old = byPath(base.files),
    next = byPath(merged.files)
  const updates = []
  const add = (name, bytes, inline = false) => {
    const sha = blob(bytes)
    if (tree.get(name)?.sha === sha) return
    const entry = { path: name, mode: '100644', type: 'blob' }
    if (inline) entry.content = bytes.toString('utf8')
    else {
      const uploaded = api('repos/' + vault + '/git/blobs', {
        encoding: 'base64',
        content: bytes.toString('base64'),
      })
      check(uploaded.sha === sha, '上传校验失败 ' + name)
      entry.sha = sha
    }
    updates.push(entry)
  }
  for (const f of local.files)
    if (!equal(old.get(f.name), f))
      add(f.name, fs.readFileSync(safe(dir, f.name)), f.name.endsWith('.md') && f.size < 500000)
  for (const name of old.keys())
    if (!next.has(name)) updates.push({ path: name, mode: '100644', type: 'blob', sha: null })
  add('archive.json', encode(merged), true)
  add('site.json', encode(site), true)
  return updates
}
async function publish(dir) {
  checkPrivate()
  const before = head()
  const selected = opened()
  check(
    !selected.names.length || selected.commit === before,
    '远端已变化，保留本地文件，请先核对其他设备的修改',
  )
  const base = indexAt(before)
  const local = read(path.join(dir, 'archive.json'))
  verify(dir)
  const { scopes, categories, sources } = plan()
  check(equal(inventory(sources), local.files), '构建期间原稿已修改，请重新发布')
  guardScopes(base, scopes, selected.names)
  const withdrawn = selected.names.filter((name) => !local.notes[name])
  for (const name of withdrawn)
    check(
      scopes.some((s) => s.name === name && s.type === 'file'),
      '本地文件缺失，不会自动撤下远端笔记 ' + name,
    )
  const merged = merge(base, local, selected.names, withdrawn)
  const locked = categories.flatMap((c) =>
    c.groups.flatMap((g) =>
      g.notes.filter((n) => n.locked).map((n) => ({ group: g.id, id: n.id, title: n.title })),
    ),
  )
  const catalog = read('content/catalog.json')
  for (const section of catalog)
    if (!categories.some((c) => c.id === section.id)) {
      const scope = scopes.find((s) => s.name === 'content/' + section.id + '/_project.yml')
      if (scope?.policy.access !== 'public' || !scope.policy.listed) section.showWhenEmpty = false
    }
  const code = api('repos/wonder-lan/wonderland/git/ref/heads/main').object.sha
  const site = { code, release: randomUUID(), catalog, locked }
  const prevTree = treeAt(before)
  const updates = changeSet(
    base,
    merged,
    local,
    dir,
    site,
    new Map(prevTree.tree.map((t) => [t.path, t])),
  )
  const git = 'repos/' + vault + '/git/'
  const parent = api(git + 'commits/' + before)
  const created = api(git + 'trees', { base_tree: parent.tree.sha, tree: updates })
  const author = { name: 'wonder-lan', email: '114327776+wonder-lan@users.noreply.github.com' }
  const revision = api(git + 'commits', {
    message: 'Publish selected wonderland notes',
    author,
    committer: author,
    tree: created.sha,
    parents: [before],
  }).sha
  const remote = treeAt(revision)
  verifyTree(remote, merged, dir)
  const keep = new Set([...local.files.map((f) => f.name), ...updates.map((f) => f.path)])
  const prev = new Map(prevTree.tree.map((t) => [t.path, t.sha]))
  for (const f of merged.files)
    if (!keep.has(f.name))
      check(
        remote.tree.some((t) => t.path === f.name && t.sha === prev.get(f.name)),
        '未编辑文件发生变化',
      )
  checkPrivate()
  api(git + 'refs/heads/main', { sha: revision, force: false }, 'PATCH')
  localWrite(
    process.cwd(),
    'selected.json',
    JSON.stringify({ commit: revision, names: Object.keys(local.notes) }),
  )
  localWrite(process.cwd(), 'notes-state.json', JSON.stringify({ commit: revision, cold: false }))
  console.log(
    '已提交 ' +
      local.files.length +
      ' 个本机文件的快照，云端合并后共 ' +
      Object.keys(merged.notes).length +
      ' 篇公开笔记。',
  )
  fs.writeFileSync(
    path.join(dir, '../release.json'),
    JSON.stringify({ revision, release: site.release }),
  )
}

function releaseAt(dir) {
  return read(path.join(dir, '../release.json'))
}
async function waitForSite(dir) {
  const { revision, release } = releaseAt(dir)
  let built = false
  console.log('等待私有仓库构建整站和 Pages 发布…')
  for (let n = 0; n < 150; n++) {
    if (n) await new Promise((resolve) => setTimeout(resolve, 7000))
    try {
      if (!built) {
        const run = api(
          'repos/' + vault + '/actions/runs?head_sha=' + revision + '&per_page=5',
        ).workflow_runs.find((r) => r.name === 'Publish wonderland')
        if (!run || run.status !== 'completed') continue
        check(run.conclusion === 'success', '云端构建失败，请查看 ' + run.html_url)
        console.log('云端构建完成 ' + run.html_url)
        built = true
      }
      const pages = api('repos/' + web + '/pages/builds/latest')
      if (
        pages.status !== 'built' ||
        raw(web, 'wonderland-release.txt', pages.commit).trim() !== release
      )
        continue
      const live = execFileSync(
        'curl',
        [
          '-fsS',
          '--max-time',
          '18',
          'https://wonder-lan.github.io/wonderland-release.txt?r=' + release,
        ],
        { encoding: 'utf8' },
      )
      if (live.trim() !== release) continue
      const catalog = JSON.parse(raw(web, 'wonderland-index.json', pages.commit))
      const listed = catalog
        .flatMap((c) => c.groups.flatMap((g) => g.notes))
        .filter((n) => !n.locked)
      const expected = Object.values(indexAt(revision).notes)
        .map((n) => n.id)
        .sort()
      check(
        equal(listed.map((n) => n.id).sort(), expected) &&
          listed.every((n) => /^[0-9a-f]{64}$/.test(n.blockKey)),
        '线上目录不完整',
      )
      check(head() === revision, '已有新版本，停止部署 Worker')
      localWrite(process.cwd(), 'worker-catalog.json', JSON.stringify(catalog))
      console.log('Pages 已上线，共 ' + expected.length + ' 篇公开笔记。')
      return
    } catch (error) {
      if (!error.status) throw error
    }
  }
  throw Error('未确认本次上线，保留本地文件。请检查 GitHub Actions。')
}
function clean(dir) {
  const { revision } = releaseAt(dir)
  checkPrivate()
  const full = indexAt(revision)
  const remote = treeAt(revision)
  verifyTree(remote, full, dir)
  check(head() === revision, '远端已有更新，停止清理')
  offload(process.cwd(), dir, revision, remote, full)
  for (const f of ['selected.json', 'worker-catalog.json'])
    fs.rmSync('.local/' + f, { force: true })
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [cmd, arg, param, sha] = process.argv.slice(2)
  switch (cmd) {
    case 'private':
      checkPrivate()
      break
    case 'list':
      for (const [name, n] of Object.entries(indexAt(head()).notes))
        console.log(name.slice(8, -3) + '\t' + n.title + '\t' + n.assets.length + ' 个附件')
      break
    case 'new':
      newNote(arg, param)
      break
    case 'choose':
      choose(arg, param, sha)
      break
    case 'finish':
      finishPull(arg, param)
      break
    case 'publish':
      await publish(arg)
      break
    case 'wait':
      await waitForSite(arg)
      break
    case 'clean':
      clean(arg)
      break
    default:
      throw Error('未知操作')
  }
}
