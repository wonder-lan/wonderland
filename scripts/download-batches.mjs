// Request the exact blobs of a pinned private commit in retryable batches.
import fs from 'node:fs'
import path from 'node:path'
const [repo, commit] = process.argv.slice(2)
const { sha, tree, truncated } = JSON.parse(fs.readFileSync(0, 'utf8'))
if (sha !== commit || truncated !== false || !Array.isArray(tree)) throw Error('备份文件清单不完整')
let size = 0,
  batch = 0
const seen = new Set()
const groups = [[]]
for (const entry of tree) {
  if (entry.type === 'tree') continue
  if (
    entry.type !== 'blob' ||
    entry.mode !== '100644' ||
    !/^[a-f0-9]{40}$/.test(entry.sha) ||
    !Number.isSafeInteger(entry.size) ||
    entry.size < 0
  )
    throw Error('非预期的备份文件')
  if (seen.has(entry.sha)) continue
  seen.add(entry.sha)
  if (size && size + entry.size > 24 * 1024 * 1024) {
    batch++
    groups.push([])
    size = 0
  }
  groups[batch].push(entry.sha)
  size += entry.size
}
if (!seen.size) throw Error('备份文件清单为空')
groups.forEach((group, i) =>
  fs.writeFileSync(
    path.join(repo, '.git', 'download-' + String(i).padStart(5, '0')),
    group.join('\n') + '\n',
    { flag: 'wx' },
  ),
)
