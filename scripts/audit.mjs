import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'

const read = (name) =>
  JSON.parse(fs.readFileSync('docs/.vitepress/theme/generated/' + name + '.json', 'utf8'))
const dist = 'docs/.vitepress/dist'
// The Worker assets directory is also required on sites without shared notes.
fs.mkdirSync(path.join(dist, 'bundles'), { recursive: true })
const catalog = read('catalog')
const notes = catalog.flatMap((c) => c.groups.flatMap((g) => g.notes))
const expected = new Set([
  'index.html',
  '404.html',
  'read/index.html',
  'archives/index.html',
  'about/index.html',
  ...catalog.map((c) => c.id + '/index.html'),
])
const publicNotes = notes.filter((note) => !note.locked)
assert.match(fs.readFileSync(path.join(dist, 'archives/index.html'), 'utf8'), /about\/#writing/)
const archive = fs.readFileSync(path.join(dist, 'about/index.html'), 'utf8')
assert.ok(archive.includes('https://github.com/wonder-lan'), '关于我缺少 GitHub 主页')
assert.ok(archive.includes('写作足迹'), '缺少写作足迹页面')
// The server-rendered archive shows only the most recent year's public notes.
const latestYear = publicNotes
  .map((n) => n.updated.slice(0, 4))
  .sort()
  .at(-1)
for (const note of publicNotes) {
  if (note.updated.startsWith(latestYear))
    assert.ok(archive.includes('data-date="' + note.updated + '"'), '缺少归档日期 ' + note.updated)
}
for (const n of notes.filter((n) => n.locked))
  assert.ok(!archive.includes(n.url), '归档泄露加密链接')
const pdfs = new Set(publicNotes.flatMap((note) => (note.pdf ? [note.pdf.slice(1)] : [])))
for (const pdf of pdfs) assert(fs.existsSync(path.join(dist, pdf)), '缺少配套 PDF ' + pdf)
const search = read('search')
assert.deepEqual(
  new Set(search.map((row) => row.id)),
  new Set(publicNotes.map((n) => n.id)),
  '搜索清单与可公开检索的文章不一致',
)
let count = 0
for (const { id, blocks } of search) {
  const { url } = publicNotes.find((n) => n.id === id)
  expected.add(url.slice(1))
  const html = fs.readFileSync(dist + url, 'utf8')
  for (const { id: anchor } of blocks) {
    assert.ok(html.includes('id="' + anchor + '"'), url + ' 缺少搜索目标 ' + anchor)
    count++
  }
}
const report = JSON.parse(fs.readFileSync('.local/publish-report.json', 'utf8'))
const packets = new Set()
for (const row of report.filter((s) => s.url?.startsWith('/read/'))) {
  const token = row.url.split('?n=')[1]
  const filename = token + '.json'
  const data = JSON.parse(fs.readFileSync(path.join(dist, 'bundles', filename), 'utf8'))
  packets.add('bundles/' + filename)
  if (row.policy.access === 'encrypted') {
    assert.deepEqual(Object.keys(data).sort(), ['data', 'iv', 'mode', 'salt', 'v'])
    assert.equal(data.mode, 'encrypted')
  } else assert.equal(data.mode, 'unlisted')
  if (!row.policy.listed) assert(!JSON.stringify(catalog).includes(token), '隐藏链接出现在公开目录')
}
for (const file of fs.readdirSync(dist, { recursive: true })) {
  const name = file.split(path.sep).join('/')
  if (/\.pdf$/i.test(name)) assert(pdfs.has(name), '发布目录中出现额外 PDF ' + name)
  if (name.endsWith('.html')) assert(expected.has(name), '发布目录存在意外页面 ' + name)
  if (name.startsWith('bundles/')) assert(packets.has(name), '存在旧分享包')
  if (
    /\.(?:map|md|yml|sqlite(?:-\w+)?)$|(?:^|\/)(?:keys\.json|oauth\.json|publish-report\.json|route-seed)$/.test(
      name,
    )
  )
    throw Error('不允许的发布文件 ' + name)
}
console.log(
  'Verified ' +
    count +
    ' paragraph anchors, ' +
    publicNotes.length +
    ' public articles, ' +
    packets.size +
    ' shared bundles',
)
