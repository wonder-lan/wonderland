// Runs in the private repository's Actions checkout, never in Pages.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { inventory, verify } from './archive.mjs'
import { plan } from './content.mjs'
const root = path.dirname(process.env.WONDERLAND_CLOUD)
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
const archive = read('archive.json')
const { catalog } = read('site.json')
const files = verify(root)
for (const entry of files) {
  const dest = path.resolve(entry.name)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(path.join(root, entry.name), dest, fs.constants.COPYFILE_EXCL)
}
fs.writeFileSync('content/catalog.json', JSON.stringify(catalog))
const { sources, references } = plan()
assert.deepEqual(inventory(sources), archive.files, '原稿和构建范围不一致')
if (archive.notes) assert.deepEqual(references, archive.notes, '附件清单与实际引用不一致')
else
  fs.writeFileSync(
    'first-index.json',
    JSON.stringify({ ...archive, notes: references }, null, 2) + '\n',
  )
