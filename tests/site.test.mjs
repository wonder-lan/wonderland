import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { collect, plan } from '../scripts/content.mjs'
import { matches } from '../docs/.vitepress/theme/search.js'

const data = collect()
const all = data.categories.flatMap((c) =>
  c.groups.flatMap((g) => g.notes.map((n) => ({ ...n, group: g.name }))),
)
test('published notes have a unique path and a stable id', () => {
  assert.equal(data.ids.size, all.length)
  assert.equal(new Set(all.map((n) => n.url)).size, all.length)
  for (const n of all)
    if (!n.locked) assert(fs.existsSync('docs/pages' + n.url.replace(/\.html$/, '.md')))
})
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderland-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const folder = path.join(root, 'content/courses/sample')
  fs.mkdirSync(folder + '/assets', { recursive: true })
  fs.writeFileSync(
    root + '/content/catalog.json',
    JSON.stringify([{ id: 'courses', name: '测试', groups: [{ id: 'sample', name: '示例' }] }]),
  )
  const add = (id, body, access = 'public', listed = true) =>
    fs.writeFileSync(
      folder + '/' + id + '.md',
      '---\nid: ' +
        id +
        '\ntitle: ' +
        id +
        '\nupdated: "2026-10-01"\naccess: ' +
        access +
        '\nlisted: ' +
        listed +
        '\n---\n' +
        body,
    )
  return { root, folder, add }
}
test('only explicit public, listed posts and referenced assets reach staging', (t) => {
  const { root, folder, add } = fixture(t)
  fs.writeFileSync(folder + '/assets/a.png', 'one')
  fs.writeFileSync(folder + '/assets/b.png', 'two')
  fs.writeFileSync(folder + '/draft.md', 'no metadata')
  add('one', 'hello\n\n![图](./assets/a.png)')
  add('two', 'private body\n\n![图](./assets/b.png)', 'omit')
  add('three', 'private body', 'public', false)
  const { index } = collect(root)
  assert.deepEqual(
    index.map((x) => x.id),
    ['one'],
  )
  assert(!JSON.stringify(index).includes('private body'))
  const generated = root + '/docs/pages/courses/sample'
  assert.deepEqual(fs.readdirSync(generated + '/assets'), ['a.png'])
  add('one', 'changed', 'omit')
  collect(root)
  assert(!fs.existsSync(generated + '/one.md'))
  assert(!fs.existsSync(generated + '/assets/a.png'))
})
test('paragraph anchors disambiguate duplicate matches and survive unrelated edits', (t) => {
  const { root, add } = fixture(t)
  const text = '## 标题\n\n提交回执\n\n提交回执\n\n- 再查回执\n\nthis is **UCD**'
  add('one', text)
  const doc = [{ id: 'one', group: 'sample', title: '测试' }]
  const search = (q) => matches(doc, collect(root).index, q)
  const ids = search('回执').map((r) => r.anchor)
  assert.equal(ids.length, 3)
  assert.equal(new Set(ids).size, 3)
  assert.equal(search('ucd')[0].term, 'UCD')
  assert.equal(search('标题')[0].anchor.slice(0, 2), 'h-')
  assert.equal(search('测试')[0].anchor, 'title')
  add('one', '新段落\n\n' + text)
  assert.deepEqual(
    search('回执').map((r) => r.anchor),
    ids,
  )
})

test('empty public sections are opt-in and respect project visibility', (t) => {
  const { root, add } = fixture(t)
  const catalog = path.join(root, 'content/catalog.json')
  const config = JSON.parse(fs.readFileSync(catalog, 'utf8'))
  const project = path.join(root, 'content/courses/_project.yml')
  const page = path.join(root, 'docs/pages/courses/index.md')
  fs.writeFileSync(project, 'access: public\n')
  assert.equal(collect(root).categories.length, 0)
  config[0].showWhenEmpty = true
  fs.writeFileSync(catalog, JSON.stringify(config))
  add('unlisted', 'hidden body', 'public', false)
  const empty = collect(root)
  assert.deepEqual(empty.categories[0].groups, [])
  assert.deepEqual(empty.index, [])
  assert.ok(fs.existsSync(page))
  add('first', 'public essay')
  const published = collect(root)
  assert.deepEqual(
    published.categories[0].groups[0].notes.map((n) => n.id),
    ['first'],
  )
  assert.deepEqual(
    published.index.map((n) => n.id),
    ['first'],
  )
  fs.unlinkSync(path.join(root, 'content/courses/sample/first.md'))
  for (const policy of ['access: public\nlisted: false', 'access: omit']) {
    fs.writeFileSync(project, policy)
    assert.deepEqual(collect(root).categories, [])
    assert.ok(!fs.existsSync(page))
  }
})

test('publish a companion PDF only while its Markdown is public and listed', (t) => {
  const { root, folder, add } = fixture(t)
  fs.writeFileSync(folder + '/assets/note.pdf', '%PDF-1.7')
  function save(access, listed) {
    add('one', 'test', access, listed)
    const p = folder + '/one.md'
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('title:', 'pdf: note.pdf\ntitle:'))
    return collect(root)
  }
  const pdf = '/courses/sample/assets/note.pdf'
  const file = root + '/docs/pages/public' + pdf
  const { categories } = save('public', true)
  assert.equal(categories[0].groups[0].notes[0].pdf, pdf)
  assert(fs.existsSync(file))
  save('public', false)
  assert(!fs.existsSync(file))
  save('omit', false)
  assert(!fs.existsSync(file))
})

test('course notation, formulae and image dimensions survive rendering', (t) => {
  const { root, folder, add } = fixture(t)
  fs.writeFileSync(folder + '/assets/p.png', 'one')
  add(
    'notation',
    '集合 = { 部件，连接件，配置 }\n\n$x^2$\n\n![示例](./assets/p.png "=340x180")',
    'public',
    false,
  )
  const { files } = plan(root)
  const body = [...files.entries()].find(([f]) => f.includes('/bundles/'))[1]
  const { payload } = JSON.parse(body)
  assert.match(payload.html, /集合 = \{ 部件，连接件，配置 \}/)
  assert.match(payload.html, /class="katex"/)
  assert.match(payload.html, /width="340" height="180" loading="lazy"/)
  assert(!payload.html.includes('title="='))
})
