import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { plan } from './content.mjs'
import { localWrite } from './envelope.mjs'

const digest = (b) => createHash('sha256').update(b).digest('hex')
const check = (ok, message) => {
  if (!ok) throw new Error(message)
}
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
export const safe = (base, name) => {
  const parts = name.split('/')
  const [area, section, group] = parts
  const last = parts.at(-1)
  const isAsset = parts.at(-2) === 'assets' && parts.length >= 5
  check(
    area === 'content' &&
      section &&
      group &&
      parts.length >= 4 &&
      parts.every((v) => v && !v.startsWith('.') && !/[\\\x00-\x1f:]/.test(v)) &&
      (isAsset
        ? /\.(png|jpe?g|gif|svg|webp|avif|pdf)$/i.test(last)
        : /^[a-z0-9-]+\.md$/.test(last)),
    '意外的备份路径 ' + name,
  )
  let f = path.resolve(base)
  for (const part of parts) {
    f = path.join(f, part)
    const st = fs.lstatSync(f, { throwIfNoEntry: false })
    check(
      !st || (f === path.resolve(base, name) ? st.isFile() : st.isDirectory()),
      '备份路径不能包含链接 ' + name,
    )
  }
  return f
}

export function inventory(sources) {
  return [...sources]
    .map(([name, bytes]) => ({ name, size: bytes.length, sha256: digest(bytes) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}
export function exportNotes(dir, sources, notes) {
  const files = inventory(sources)
  for (const { name } of files) {
    const to = safe(dir, name)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, sources.get(name), { flag: 'wx', mode: 0o600 })
  }
  fs.writeFileSync(
    path.join(dir, 'archive.json'),
    JSON.stringify({ version: 1, files, notes }, null, 2) + '\n',
    { flag: 'wx' },
  )
  console.log(
    '本次备份包含 ' +
      files.filter((f) => f.name.endsWith('.md')).length +
      ' 篇公开笔记，共 ' +
      files.length +
      ' 个文件。',
  )
}
export function verify(dir) {
  const { version, files } = json(path.join(dir, 'archive.json'))
  check(version === 1 && Array.isArray(files), '无效的备份格式')
  const names = new Set()
  for (const { name, sha256, size } of files) {
    const bytes = fs.readFileSync(safe(dir, name))
    check(
      bytes.length === size && digest(bytes) === sha256 && !names.has(name),
      '备份校验失败 ' + name,
    )
    names.add(name)
  }
  return files
}

const record = 'notes-state.json'
function state(root, commit, cold) {
  check(/^[0-9a-f]{40}$/.test(commit), '无效的备份版本')
  localWrite(root, record, JSON.stringify({ commit, cold }) + '\n')
}
export function restore(root, dir, commit) {
  const files = verify(dir)
  // Preflight the entire download before changing a single local file.
  const missing = []
  for (const entry of files) {
    const dest = safe(root, entry.name)
    if (!fs.existsSync(dest)) missing.push(entry.name)
    else
      check(
        digest(fs.readFileSync(dest)) === entry.sha256,
        '保留了本机同名文件，请先移到其他位置再恢复：' + entry.name,
      )
  }
  for (const name of missing) {
    const file = safe(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.copyFileSync(safe(dir, name), file, fs.constants.COPYFILE_EXCL)
    fs.chmodSync(file, 0o600)
  }
  for (const f of files)
    check(digest(fs.readFileSync(safe(root, f.name))) === f.sha256, '恢复后文件不一致 ' + f.name)
  state(root, commit, false)
  console.log('已恢复并校验 ' + files.length + ' 个文件。')
}

export function offload(root, dir, commit, tree, full = null) {
  check(tree.sha === commit, '私有仓库版本不匹配')
  const files = verifyRemote(dir, tree, full)
  // The remote may have accepted the prior snapshot while an editor kept writing.
  // Keep the entire local tree if its current publication plan is different.
  check(
    JSON.stringify(inventory(plan(root).sources)) === JSON.stringify(files),
    '发布期间内容已变化，保留全部本地原稿，请检查后重新发布。',
  )
  const names = new Set(files.map((f) => f.name))
  const shared = new Set()
  for (const f of files) {
    if (!f.name.endsWith('.md')) continue
    const folder = path.dirname(f.name)
    // A draft, excluded or unlisted sibling may still need a published asset.
    if (
      fs
        .readdirSync(path.join(root, folder))
        .some((n) => /\.md$/i.test(n) && !names.has(folder + '/' + n))
    )
      shared.add(folder)
  }
  const targets = files.filter(
    (f) => f.name.endsWith('.md') || !shared.has(path.dirname(path.dirname(f.name))),
  )
  for (const f of targets)
    check(digest(fs.readFileSync(safe(root, f.name))) === f.sha256, '已更改，停止清理 ' + f.name)
  // Mark the archive as recoverable first, even if cleanup is interrupted.
  state(root, commit, true)
  let bytes = 0
  for (const f of targets) {
    const file = safe(root, f.name)
    check(digest(fs.readFileSync(file)) === f.sha256, '有文件刚被修改，已中止清理 ' + f.name)
    fs.unlinkSync(file)
    bytes += f.size
  }
  for (const name of [
    'docs/pages',
    'docs/.vitepress/dist',
    'docs/.vitepress/cache',
    'docs/.vitepress/theme/generated',
  ]) {
    const file = path.resolve(root, name)
    if (fs.existsSync(file) && fs.realpathSync(file) === file)
      fs.rmSync(file, { recursive: true, force: true })
  }
  fs.rmSync(path.join(root, '.local/publish-report.json'), { force: true })
  console.log(
    '已清理 ' +
      targets.length +
      ' 个已备份文件（' +
      (bytes / 1048576).toFixed(1) +
      ' MiB）和生成目录。',
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [, , command, dir, commit] = process.argv
  const root = process.cwd()
  const file = path.join(root, '.local', record)
  if (command === 'status') {
    if (!fs.existsSync(file)) console.log('new')
    else {
      const s = json(file)
      check(typeof s.cold === 'boolean' && /^[0-9a-f]{40}$/.test(s.commit), '备份状态异常')
      console.log(s.cold ? 'cold' : s.commit)
    }
  } else if (command === 'remote') verifyRemote(dir, JSON.parse(fs.readFileSync(0, 'utf8')))
  else if (command === 'verify') console.log('校验通过', verify(dir).length)
  else if (command === 'restore') restore(root, dir, commit)
  else if (command === 'published') state(root, commit, false)
  else if (command === 'offload') offload(root, dir, commit, JSON.parse(fs.readFileSync(0, 'utf8')))
  else throw Error('未知的备份命令')
}

// GitHub exposes each stored Git blob ID. Compare the complete private tree,
// including the manifest, before allowing any original to be removed.
export function verifyRemote(dir, tree, full = null) {
  const files = verify(dir)
  const expected = new Set([...files.map((f) => f.name), 'archive.json'])
  check(tree.truncated === false && Array.isArray(tree.tree), '远端文件清单不完整')
  for (const entry of tree.tree) {
    if (entry.type === 'tree' || (full && !expected.has(entry.path))) continue
    check(
      entry.type === 'blob' && entry.mode === '100644' && expected.delete(entry.path),
      '远端文件异常 ' + entry.path,
    )
    const bytes =
      full && entry.path === 'archive.json'
        ? Buffer.from(JSON.stringify(full, null, 2) + '\n')
        : fs.readFileSync(path.join(dir, entry.path))
    const id = createHash('sha1')
      .update('blob ' + bytes.byteLength + '\0')
      .update(bytes)
      .digest('hex')
    check(entry.sha === id && entry.size === bytes.byteLength, '远端文件与原稿不同 ' + entry.path)
  }
  check(!expected.size, '远端缺少备份文件')
  console.log('已逐一核对 GitHub 中的 ' + files.length + ' 个原稿与附件。')
  return files
}
