import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { collect } from '../scripts/content.mjs'
import { localWrite } from '../scripts/envelope.mjs'
import { decrypt } from '../docs/.vitepress/theme/unlock.js'
import { apply, snapshot } from '../scripts/manage/server.mjs'

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-privacy-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const folder = 'content/courses/sample/'
  function put(filename, data) {
    fs.mkdirSync(path.dirname(path.join(root, filename)), { recursive: true })
    fs.writeFileSync(path.join(root, filename), data)
  }
  const read = (filename) => fs.readFileSync(path.join(root, filename), 'utf8')
  const json = (filename) => JSON.parse(read(filename))
  function note(id, head = '', body = '内容 ' + id, dir = folder) {
    put(
      dir + id + '.md',
      '---\nid: ' +
        id +
        '\ntitle: 标题 ' +
        id +
        '\nupdated: "2026-12-25"\n' +
        head +
        '\n---\n' +
        body,
    )
  }
  put(
    'content/catalog.json',
    JSON.stringify([{ id: 'courses', name: '课程', groups: [{ id: 'sample', name: '目录' }] }]),
  )
  put('content/courses/_project.yml', 'access: public\n')
  const key = 'WP_TEST_' + randomUUID().replaceAll('-', '').toUpperCase(),
    pass = randomUUID()
  localWrite(root, 'keys.json', JSON.stringify({ [key]: pass }))
  const encryption = 'access: encrypted\nkeyRef: ' + key
  function get(data, name) {
    const link = data.scopes.find((s) => s.name.endsWith('/' + name + '.md')).url
    const id = link.split('?n=')[1]
    const packet = json('docs/pages/public/bundles/' + id + '.json')
    return { id, packet }
  }
  return { root, folder, put, note, read, json, encryption, pass, get }
}
test('project, nested directory and file policies compose independently and omit blocks the subtree', (t) => {
  const { root, folder, put, note, encryption } = fixture(t)
  put('content/courses/_project.yml', encryption)
  note('default')
  put(folder + 'nested/_policy.yml', 'listed: false')
  note('deep', '', 'abc', folder + 'nested/deeper/')
  note(
    'exception',
    'access: public\nlisted: true\nallowPublishOverride: true',
    'abc',
    folder + 'nested/',
  )
  const data = collect(root)
  assert.deepEqual(
    data.index.map((doc) => doc.id),
    ['exception'],
  )
  assert.equal(data.categories[0].groups[0].notes.length, 2)
  const hidden = data.scopes.find((row) => row.name.endsWith('deep.md'))
  assert.equal(hidden.policy.access, 'encrypted')
  assert.equal(hidden.policy.listed, false)
  assert(!JSON.stringify(data.categories).includes('deep'))
  put(folder + '_policy.yml', 'access: omit')
  const stopped = collect(root)
  assert.deepEqual(stopped.categories, [])
  assert.deepEqual(stopped.index, [])
  assert.deepEqual(fs.readdirSync(path.join(root, 'docs/pages/public/bundles')), [])
})
test('unlisting removes title and URL from navigation, search and public Markdown; hidden is readable by link', (t) => {
  const { root, note, get, read } = fixture(t)
  note('first', 'access: hidden')
  note('second', 'listed: false')
  const data = collect(root)
  for (const name of ['first', 'second']) {
    const { id, packet } = get(data, name)
    assert.equal(packet.mode, 'unlisted')
    assert.ok(packet.payload.html.includes('内容 ' + name))
    for (const file of ['catalog', 'search']) {
      const content = read('docs/.vitepress/theme/generated/' + file + '.json')
      assert(!content.includes(id) && !content.includes(name))
    }
  }
  assert.equal(data.index.length, 0)
  assert.equal(get(collect(root), 'first').id, get(data, 'first').id)
})
test('one authenticated payload protects Markdown and original image bytes and excludes private metadata', async (t) => {
  const { root, put, note, pass, encryption, get } = fixture(t)
  const image = '<svg xmlns="http://www.w3.org/2000/svg"><text>RAW_PRIVATE_IMAGE</text></svg>'
  const dir = 'private/courses/sample/'
  put('private/courses/_project.yml', encryption)
  put(dir + 'assets/插图.svg', image)
  note(
    'private-example',
    'listed: false',
    '## SecretHeading\n\nSecretParagraph\n\n![隐藏文字](./assets/插图.svg)\n\n![同上](./assets/插图.svg)',
    dir,
  )
  const first = collect(root)
  const { packet, id } = get(first, 'private-example')
  assert.deepEqual(first.index, [])
  const dirPath = path.join(root, 'docs')
  for (const filename of fs.readdirSync(dirPath, { recursive: true })) {
    const file = path.join(dirPath, filename)
    if (!fs.statSync(file).isFile()) continue
    const raw = filename + fs.readFileSync(file, 'utf8')
    for (const value of [
      'private-example',
      'SecretHeading',
      'SecretParagraph',
      '插图.svg',
      '隐藏文字',
      image,
      Buffer.from(image).toString('base64'),
      pass,
    ])
      assert(!raw.includes(value))
  }
  const unlocked = await decrypt(packet, pass, id)
  assert.equal(unlocked.images.length, 1)
  assert.equal(Buffer.from(unlocked.images[0].data, 'base64').toString(), image)
  assert(unlocked.html.includes('SecretParagraph'))
  assert(!unlocked.html.includes('插图.svg'))
  await assert.rejects(decrypt(packet, 'incorrect', id))
  await assert.rejects(decrypt(packet, pass, 'another-document'))
  const next = get(collect(root), 'private-example')
  assert.equal(next.id, id)
  assert.notEqual(next.packet.salt, packet.salt)
  assert.notEqual(next.packet.iv, packet.iv)
})
test('missing keys, unknown fields, unsafe overrides, invalid images and plain copies stop publication', (t) => {
  const { root, folder, put, note, encryption } = fixture(t)
  note('safe', 'access: encrypted')
  assert.throws(() => collect(root), /未配置/)
  note('safe', 'access: encrpted')
  assert.throws(() => collect(root), /access/)
  note('safe', 'acess: encrypted')
  assert.throws(() => collect(root), /不支持/)
  put(folder + '_policy.yml', encryption)
  note('safe', 'access: public')
  assert.throws(() => collect(root), /allowPublishOverride/)
  note('safe', '', '![私密](./assets/s.png)')
  assert.throws(() => collect(root), /图片/)
  put(folder + 'assets/s.png', 'PRIVATE')
  note('open', 'access: public\nallowPublishOverride: true', '![明文](./assets/copy.png)')
  put(folder + 'assets/copy.png', 'PRIVATE')
  assert.throws(() => collect(root), /相同图片/)
})
test('manager previews changes and saves only confirmed publication changes, without sending a key back', (t) => {
  const { root, folder, note, read, get } = fixture(t)
  note('one')
  collect(root)
  const site = 'http://127.0.0.1:5173'
  const request = {
    name: folder + '_policy.yml',
    revision: snapshot(root, site).revision,
    access: 'encrypted',
    keyRef: 'QA_LOCAL',
    password: randomUUID(),
    listed: false,
  }
  assert.equal(apply(root, site, { ...request, preview: true }).changes.length, 1)
  assert(!fs.existsSync(path.join(root, request.name)))
  const after = apply(root, site, { ...request, preview: false })
  assert(!JSON.stringify(after).includes(request.password))
  assert(!read(request.name).includes(request.password))
  assert.equal(get(collect(root), 'one').packet.mode, 'encrypted')
  assert.throws(() => apply(root, site, request), /配置已更新/)
  const open = {
    name: folder + 'one.md',
    revision: after.revision,
    access: 'public',
    override: true,
    listed: true,
    preview: false,
  }
  assert.throws(() => apply(root, site, open), /扩大可见范围/)
  apply(root, site, { ...open, confirmed: true })
  assert.equal(collect(root).index.length, 1)
  assert(read(open.name).endsWith('内容 one'))
})
