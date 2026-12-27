// The checked Pages tree is already in the staging index. Only split large
// transfers, and only write path lists inside this temporary clone's .git.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const stage = process.argv[2]
const changed = execFileSync(
  'git',
  ['-C', stage, 'diff', '--cached', '--name-only', '--no-renames', '--diff-filter=AM', '-z'],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
)
const limit = 32 * 1024 * 1024
const batches = []
let paths = [],
  bytes = 0
for (const name of changed.split('\0')) {
  if (!/\.(?:pdf|png|jpe?g|gif|svg|webp|avif)$/i.test(name)) continue
  const size = fs.statSync(path.join(stage, name)).size
  if (bytes + size > limit && paths.length) {
    batches.push(paths)
    paths = []
    bytes = 0
  }
  paths.push(name)
  bytes += size
}
if (batches.length) {
  batches.push(paths)
  batches.forEach((files, i) => {
    const name = 'upload-part-' + String(i + 1).padStart(5, '0')
    fs.writeFileSync(path.join(stage, '.git', name), files.join('\0') + '\0', { flag: 'wx' })
  })
}
