import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { plan } from '../scripts/content.mjs'

function fixture(t, section, groups) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-groups-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = path.join(root, 'content', section)
  for (const group of groups) fs.mkdirSync(path.join(dir, group.id), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'content/catalog.json'),
    JSON.stringify([{ id: section, name: section, groups, showWhenEmpty: true }]),
  )
  fs.writeFileSync(path.join(root, 'content/_project.yml'), 'access: public\n')
  const add = (g, id, date = '2026-12-01') =>
    fs.writeFileSync(
      path.join(dir, g, id + '.md'),
      '---\nid: ' + id + '\ntitle: ' + id + '\nupdated: "' + date + '"\n---\n\n正文',
    )
  return { root, dir, add }
}

test('the course index interleaves Latin names and pinyin without reordering lessons', (t) => {
  const groups = [
    ['soft', '软件安全'],
    ['os', '操作系统'],
    ['course', '编译原理'],
    ['dev', 'DevOps'],
    ['cpp', 'C++'],
    ['testing', '软件测试'],
  ].map(([id, name]) => ({ id, name }))
  const { root, add } = fixture(t, 'courses', groups)
  for (const g of groups) add(g.id, g.id)
  add('os', 'recent', '2026-12-17')
  const { categories } = plan(root)
  assert.deepEqual(
    categories[0].groups.map((g) => g.name),
    ['编译原理', 'C++', '操作系统', 'DevOps', '软件安全', '软件测试'],
  )
  assert.deepEqual(
    categories[0].groups[2].notes.map((n) => n.id),
    ['recent', 'os'],
  )
})

test('essay directory order, original links and visibility survive a catalog-only publish', (t) => {
  const groups = JSON.parse(fs.readFileSync('content/catalog.json', 'utf8')).find(
    (c) => c.id === 'essays',
  ).groups
  const { root, dir, add } = fixture(t, 'essays', groups)
  const titles = () => plan(root).categories[0].groups.map((g) => g.name)
  assert.deepEqual(titles(), ['技术实践', '日常更新'])
  add('journal', 'offline-review-88')
  add('tech', 'tips', '2026-11-28')
  const { categories } = plan(root)
  const [tech, daily] = categories[0].groups
  assert.equal(daily.notes.length, 0)
  assert.deepEqual(
    tech.notes.map((n) => n.url),
    ['/essays/journal/offline-review-88.html', '/essays/tech/tips.html'],
  )
  fs.writeFileSync(path.join(dir, 'tech/_policy.yml'), 'listed: false\n')
  fs.writeFileSync(path.join(dir, 'daily/_policy.yml'), 'access: omit\n')
  assert.deepEqual(titles(), ['技术实践'])
  assert.deepEqual(
    plan(root).categories[0].groups[0].notes.map((n) => n.id),
    ['offline-review-88'],
  )
  const { catalog } = plan(root)
  assert.deepEqual(
    catalog[0].groups.map((g) => g.showWhenEmpty),
    [false, true, false],
  )
  fs.writeFileSync(path.join(dir, '_project.yml'), 'access: omit\n')
  assert.deepEqual(plan(root).categories, [])
})
