import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pick, merge, guardScopes } from '../scripts/sparse.mjs'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { plan } from '../scripts/content.mjs'
import { inventory } from '../scripts/archive.mjs'

const prefix = 'content/courses/compilers/'
const [one, two, image, pdf, shared] = [
  'lec-01.md',
  'lec-08.md',
  'assets/1.png',
  'assets/8.pdf',
  'assets/shared.png',
].map((n) => prefix + n)
const base = {
  version: 1,
  notes: {
    [one]: { id: 'one', title: '第一讲', assets: [shared, image] },
    [two]: { id: 'two', title: '第八讲', assets: [shared, pdf] },
  },
  files: [one, two, image, pdf, shared].sort().map((name) => ({ name, sha256: 'old' })),
}
test('select one file from siblings with distinct and shared dependencies', () => {
  const subset = pick(base, 'compilers/lec-08')
  for (const key of ['第八讲', 'two', 'courses/compilers/lec-08.md', two])
    assert.deepEqual(pick(base, key), subset)
  assert.deepEqual(
    subset.files.map((f) => f.name),
    [pdf, shared, two],
  )
  assert.throws(() => pick(base, 'missing'))
  const edited = structuredClone(subset)
  edited.files.find((f) => f.name === two).sha256 = 'new'
  const updated = merge(base, edited, [two])
  assert.deepEqual(pick(updated, 'one'), pick(base, 'one'))
  assert.deepEqual(pick(updated, 'two'), edited)
  assert.throws(() => merge(base, edited, []), /同名/)
  edited.files.find((f) => f.name === shared).sha256 = 'new'
  assert.throws(() => merge(base, edited, [two]), /共用/)
  assert.deepEqual(merge(base, { files: [], notes: {} }, [two], [two]), pick(base, 'one'))
  assert.throws(
    () =>
      guardScopes(
        base,
        [{ type: 'directory', name: prefix + '_policy.yml', policy: { access: 'omit' } }],
        [two],
      ),
    /尚未拉取/,
  )
})
test('a new local draft needs no network or old articles and appends without dropping them', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderland-new-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.mkdirSync(root + '/content')
  fs.writeFileSync(
    root + '/content/catalog.json',
    JSON.stringify([{ id: 'essays', groups: [{ id: 'journal' }] }]),
  )
  fs.writeFileSync(root + '/content/_project.yml', 'access: public\n')
  const name = 'content/essays/journal/spring.md'
  const args = [path.resolve('scripts/sparse.mjs'), 'new', 'essays/journal/spring', '春天']
  execFileSync(process.execPath, args, { cwd: root, env: { PATH: '' } })
  assert.equal(plan(root).sources.size, 0)
  const file = path.join(root, name)
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('draft: true', '') + '正文')
  const { sources, references } = plan(root)
  const updated = merge(base, { notes: references, files: inventory(sources) }, [])
  assert.equal(Object.keys(updated.notes).length, 3)
  assert.equal(updated.notes[name].title, '春天')
  assert.deepEqual(pick(updated, 'two'), pick(base, 'two'))
})
