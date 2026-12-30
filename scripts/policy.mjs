import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'
import { pinyin } from 'pinyin-pro'

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
function orderCourses(groups) {
  // Sort once at build time so every directory uses the same mixed Latin / Chinese order.
  const names = new Map(
    groups.map((g) => [g, pinyin(g.name || g.id, { toneType: 'none', separator: '' })]),
  )
  groups.sort((a, b) => collator.compare(names.get(a), names.get(b)))
}

const scopes = ['access', 'listed', 'keyRef', 'allowPublishOverride']
export const keyPattern = /^[A-Z][A-Z0-9_]{0,47}$/
export function checked(value) {
  if (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
    throw Error('无效的英文标识 ' + value)
  return value
}
export function rule(data, filename, document = false) {
  const fail = (msg) => {
    throw Error(filename + ' · ' + msg)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('配置应为 YAML 对象')
  const own = {}
  for (const field of Object.keys(data)) {
    if (scopes.includes(field)) own[field] = data[field]
    else if (
      !document ||
      !['id', 'title', 'updated', 'draft', 'description', 'tags', 'author', 'pdf'].includes(field)
    )
      fail('不支持的配置字段 ' + field)
  }
  if ('access' in own && !['public', 'encrypted', 'omit', 'hidden'].includes(own.access))
    fail('access 只能为 public / encrypted / hidden / omit')
  for (const field of ['listed', 'allowPublishOverride', 'draft']) {
    if (field in data && typeof data[field] !== 'boolean') fail(field + ' 必须是布尔值')
  }
  if ('keyRef' in own && (typeof own.keyRef !== 'string' || !keyPattern.test(own.keyRef)))
    fail('keyRef 请使用大写字母、数字和下划线')
  // "hidden" is shorthand for unlisting. It must never turn off inherited encryption.
  if (own.access === 'hidden') {
    if (own.listed === true) fail('hidden 与 listed: true 冲突')
    delete own.access
    own.listed = false
  }
  return own
}
export function inherit(parent, own, filename) {
  if (parent.access === 'omit') return parent
  const access = own.access ?? parent.access
  const listed = own.listed ?? parent.listed
  const keyRef = own.keyRef ?? parent.keyRef
  if (
    access !== 'omit' &&
    ((parent.access === 'encrypted' && access === 'public') || (!parent.listed && listed)) &&
    !own.allowPublishOverride
  )
    throw Error(filename + ' · 覆盖上级的加密或隐藏规则需要 allowPublishOverride: true')
  return { access, listed, keyRef }
}
export function readYaml(text, file) {
  try {
    return parse(text, { maxAliasCount: 10, prettyErrors: false }) ?? {}
  } catch {
    throw Error(file + ' · YAML 格式不正确')
  }
}
export function frontmatter(text) {
  return text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/)
}
export function scan(root, override) {
  const content = path.join(root, 'content')
  const catalog = JSON.parse(fs.readFileSync(path.join(content, 'catalog.json'), 'utf8'))
  const scopes = [],
    docs = [],
    ids = new Set(),
    groups = new Set(),
    projects = new Set()
  const relative = (file) => path.relative(root, file).split(path.sep).join('/')
  function checkDir(file) {
    if (!fs.lstatSync(file).isDirectory()) throw Error('目录不能为链接 ' + relative(file))
  }
  function scope(file, type, label, parent, meta) {
    const name = relative(file)
    let source = meta
    if (source === undefined) {
      source = {}
      if (fs.existsSync(file)) {
        if (!fs.lstatSync(file).isFile()) throw Error('配置不是普通文件 ' + name)
        source = readYaml(fs.readFileSync(file, 'utf8'), name)
      }
    }
    const own = rule(
      override?.name === name ? override.own : source,
      name,
      !!meta && override?.name !== name,
    )
    const policy = inherit(parent, own, name)
    const entry = { name, type, label, own, policy, parent, draft: !!meta?.draft }
    scopes.push(entry)
    return entry
  }
  for (const section of catalog) {
    checked(section.id)
    if (projects.has(section.id) || ['read', 'archives', 'about'].includes(section.id))
      throw Error('项目标识重复或保留 ' + section.id)
    projects.add(section.id)
    for (const group of section.groups) {
      checked(group.id)
      if (groups.has(group.id)) throw Error('分组标识重复 ' + group.id)
      groups.add(group.id)
    }
    if (section.id === 'courses') orderCourses(section.groups)
  }
  // Keep private originals out of the code repository. The private tree has independent policies.
  for (const source of ['content', 'private']) {
    const base = path.join(root, source)
    if (!fs.existsSync(base)) continue
    checkDir(base)
    const defaults = { listed: true }
    const global = scope(
      path.join(base, '_project.yml'),
      'root',
      source === 'content' ? '全站默认' : '私有原稿默认',
      defaults,
    )
    for (const section of catalog) {
      const project = path.join(base, section.id)
      if (!fs.existsSync(project)) continue
      checkDir(project)
      const current = scope(
        path.join(project, '_project.yml'),
        'project',
        section.name,
        global.policy,
      )
      function walk(group, folder, parent, parts) {
        checkDir(folder)
        const ctx = scope(
          path.join(folder, '_policy.yml'),
          'directory',
          parts.at(-1) || group.name,
          parent,
        )
        for (const item of fs
          .readdirSync(folder, { withFileTypes: true })
          .sort((a, b) => a.name.localeCompare(b.name))) {
          if (item.name.startsWith('.') || item.name === 'assets') continue
          const file = path.join(folder, item.name)
          if (item.isSymbolicLink()) throw Error('不支持符号链接 ' + relative(file))
          if (item.isDirectory()) {
            walk(group, file, ctx.policy, [...parts, item.name])
            continue
          }
          if (!item.isFile() || !item.name.endsWith('.md')) continue
          const text = fs.readFileSync(file, 'utf8')
          const fields = frontmatter(text)
          if (!fields) continue
          const meta = readYaml(fields[1], relative(file))
          const ref = scope(file, 'file', meta.title || item.name, ctx.policy, meta)
          const id = checked(meta.id)
          if (ids.has(id)) throw Error('重复笔记 ID ' + id)
          ids.add(id)
          const policy = meta.draft ? { ...ref.policy, access: 'omit' } : ref.policy
          ref.policy = policy
          if (!policy.access || policy.access === 'omit') continue
          if (source === 'private' && policy.access !== 'encrypted')
            throw Error(ref.name + ' · private 原稿只允许加密或不发布')
          if (
            typeof meta.title !== 'string' ||
            !meta.title.trim() ||
            !/^\d{4}-\d{2}-\d{2}$/.test(meta.updated)
          )
            throw Error('检查标题与日期 ' + ref.name)
          docs.push({
            file,
            folder,
            ref,
            meta,
            section: section.id,
            group: group.id,
            parts,
            stem: item.name.slice(0, -3),
            original: text,
            body: fields[2],
          })
        }
      }
      for (const group of section.groups) {
        const folder = path.join(project, group.id)
        if (fs.existsSync(folder)) walk(group, folder, current.policy, [])
      }
    }
  }
  if (override && !scopes.some((x) => x.name === override.name)) throw Error('没有找到该设置范围')
  return { catalog, scopes, docs }
}
