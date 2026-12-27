import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { collect, plan } from '../scripts/content.mjs'
import { exportNotes, verify, verifyRemote, restore, offload } from '../scripts/archive.mjs'

const commit = '1'.repeat(40)
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-archive-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = path.join(root, 'backup'),
    folder = path.join(root, 'content/courses/topic')
  fs.mkdirSync(dir)
  fs.mkdirSync(folder + '/assets', { recursive: true })
  fs.writeFileSync(
    root + '/content/catalog.json',
    JSON.stringify([{ id: 'courses', groups: [{ id: 'topic' }] }]),
  )
  const add = (name, meta = '') =>
    fs.writeFileSync(
      folder + '/' + name + '.md',
      '---\nid: ' +
        name +
        '\ntitle: 原稿\nupdated: "2026-12-01"\naccess: public\n' +
        meta +
        '---\n正文\n\n![图](./assets/a.png)',
    )
  add('article', 'pdf: note.pdf\n')
  fs.writeFileSync(folder + '/assets/a.png', 'asset')
  fs.writeFileSync(folder + '/assets/note.pdf', '%PDF-1.7')
  fs.writeFileSync(folder + '/assets/other.png', 'unreferenced')
  const save = () => {
    collect(root, (s) => exportNotes(dir, s))
    const files = ['archive.json', ...verify(dir).map((f) => f.name)]
    return {
      sha: commit,
      truncated: false,
      tree: files.map((name) => {
        const b = fs.readFileSync(dir + '/' + name)
        return {
          path: name,
          mode: '100644',
          size: b.length,
          type: 'blob',
          sha: createHash('sha1')
            .update('blob ' + b.length + '\0')
            .update(b)
            .digest('hex'),
        }
      }),
    }
  }
  return { root, dir, folder, save, add }
}
test('a checked public release round trips Markdown, images and PDF exactly', (t) => {
  const { root, dir, folder, save } = fixture(t)
  const tree = save()
  const old = plan(root).sources
  assert.equal(old.size, 3)
  offload(root, dir, commit, tree)
  assert(!fs.existsSync(root + '/docs/pages'))
  assert(!fs.existsSync(folder + '/article.md'))
  assert(!fs.existsSync(folder + '/assets/a.png'))
  assert(!fs.existsSync(folder + '/assets/note.pdf'))
  assert(fs.existsSync(folder + '/assets/other.png'))
  restore(root, dir, commit)
  assert.deepEqual(plan(root).sources, old)
})
test('drafts, unlisted, omitted and encrypted notes stay outside the backup, including sibling dependencies', (t) => {
  const { root, dir, folder, save, add } = fixture(t)
  add('draft', 'draft: true\n')
  add('hidden', 'listed: false\n')
  add('skip', 'draft: true\n')
  fs.writeFileSync(
    folder + '/skip.md',
    fs
      .readFileSync(folder + '/skip.md', 'utf8')
      .replace('access: public', 'access: omit')
      .replace('draft: true', ''),
  )
  fs.mkdirSync(root + '/private/courses/topic', { recursive: true })
  fs.writeFileSync(
    root + '/private/courses/topic/secret.md',
    '---\nid: secret\ntitle: 密文\naccess: encrypted\nkeyRef: KEY\nupdated: "2026-12-01"\n---\nsecret',
  )
  fs.mkdirSync(root + '/.local', { recursive: true })
  fs.writeFileSync(root + '/.local/keys.json', JSON.stringify({ KEY: 'test secret only' }))
  const tree = save()
  assert.equal(verify(dir).length, 3)
  offload(root, dir, commit, tree)
  for (const name of ['hidden.md', 'draft.md', 'skip.md', 'assets/a.png'])
    assert(fs.existsSync(folder + '/' + name))
  assert(fs.existsSync(root + '/private/courses/topic/secret.md'))
  assert(fs.existsSync(root + '/.local/keys.json'))
})
test('no cleanup for incomplete or altered remote entries, broken archive, or edits during publishing', (t) => {
  const { root, dir, folder, save } = fixture(t)
  const tree = save()
  for (const bad of [
    { ...tree, truncated: true },
    { ...tree, tree: tree.tree.slice(1) },
    { ...tree, tree: tree.tree.map((f) => ({ ...f, sha: commit })) },
  ]) {
    assert.throws(() => offload(root, dir, commit, bad))
    assert(fs.existsSync(folder + '/article.md'))
  }
  fs.appendFileSync(folder + '/article.md', 'updated during build')
  assert.throws(() => offload(root, dir, commit, tree), /内容已变化/)
  assert(fs.existsSync(folder + '/assets/a.png'))
  fs.appendFileSync(dir + '/content/courses/topic/article.md', 'damage')
  assert.throws(() => verifyRemote(dir, tree), /校验失败/)
})
test('restore rejects conflicting local edits and unsafe paths before writing', (t) => {
  const { root, dir, folder, save } = fixture(t)
  offload(root, dir, commit, save())
  fs.writeFileSync(folder + '/assets/note.pdf', 'mine')
  assert.throws(() => restore(root, dir, commit), /保留/)
  assert(!fs.existsSync(folder + '/article.md'))
  assert.equal(fs.readFileSync(folder + '/assets/note.pdf', 'utf8'), 'mine')
  assert.throws(() =>
    exportNotes(dir, new Map([['content/courses/topic/../oops.md', Buffer.from('bad')]])),
  )
})
