import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import MarkdownIt from 'markdown-it'
import { anchors } from './anchors.mjs'
import { checked, scan } from './policy.mjs'
import { encrypt, loadKeys, localWrite, routeSeed, tokenFor } from './envelope.mjs'

const md = new MarkdownIt({ html: false }).use(anchors)
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
}
const write = (file, body) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (!fs.existsSync(file) || !fs.readFileSync(file).equals(Buffer.from(body)))
    fs.writeFileSync(file, body)
}
function page(fields, body = '') {
  return '---\n' + JSON.stringify(fields) + '\n---\n' + body
}

function parseDoc(doc, claims) {
  const { folder, body, ref } = doc
  const sealed = ref.policy.access === 'encrypted'
  const regular = !sealed && ref.policy.listed
  const blocks = [],
    images = new Map()
  if (
    /<!--\s*@include:|^\s*<<<|<\/?(?:script|iframe|img|style|object|embed|video|audio|source)\b/im.test(
      body,
    )
  )
    throw Error('请使用自包含的 Markdown 和同级 assets 图片 ' + ref.name)
  const tokens = md.parse(body, { wonderlandIndex: blocks })
  for (const t of tokens.flatMap((t) => t.children || [])) {
    if (regular && t.type === 'link_open' && /\/read\/?\?n=|\/bundles\//.test(t.attrGet('href')))
      throw Error(ref.name + ' · 请勿在公开页面嵌入非公开分享链接')
    if (t.type !== 'image') continue
    const rel = decodeURIComponent(t.attrGet('src'))
    if (!/^\.\/assets\/[^/\\?#]+\.(?:png|jpe?g|gif|svg|webp|avif)$/i.test(rel))
      throw Error('图片应在同级 ./assets/ 中 ' + ref.name)
    const image = path.join(folder, rel)
    if (
      !fs.existsSync(image) ||
      !fs.lstatSync(image).isFile() ||
      !fs.lstatSync(path.join(folder, 'assets')).isDirectory() ||
      fs.realpathSync(image) !== path.resolve(image)
    )
      throw Error('缺失图片或不是同级普通文件 ' + ref.name)
    if (!images.has(rel)) {
      const bytes = fs.readFileSync(image)
      const hash = createHash('sha256').update(bytes).digest('hex')
      const old = claims.get(hash)
      if (old && old.sealed !== sealed)
        throw Error('加密文章与明文文章不能共用相同图片 · ' + ref.name + ' 与 ' + old.name)
      claims.set(hash, { sealed, name: ref.name })
      const mime = types[path.extname(image).slice(1).toLowerCase()]
      images.set(rel, { index: images.size, bytes, mime })
    }
    if (!regular) {
      // Leave no local path in the rendered document. The reader assigns Blob URLs in memory.
      t.attrSet('src', 'about:blank')
      t.attrSet('data-picture', String(images.get(rel).index))
    }
  }
  return { blocks, images, render: () => md.renderer.render(tokens, md.options, {}) }
}

export function plan(root = process.cwd(), override, keys = loadKeys(root)) {
  const { catalog, scopes, docs } = scan(root, override)
  const claims = new Map(),
    ids = new Set(),
    index = [],
    files = new Map(),
    sources = new Map(),
    references = {},
    categories = [],
    routes = new Set()
  const pages = path.join(root, 'docs/pages')
  const byGroup = new Map()
  let seed
  for (const doc of docs) {
    const { ref, meta, body, section, group, stem, parts } = doc
    const { access, listed, keyRef } = ref.policy
    const encrypted = access === 'encrypted'
    const { blocks, images, render } = parseDoc(doc, claims)
    const info = {
      title: meta.title,
      updated: meta.updated,
      minutes: Math.max(1, Math.ceil(body.length / 350)),
    }
    let note
    if (encrypted || !listed) {
      if (encrypted && (!keyRef || !Object.hasOwn(keys, keyRef) || !keys[keyRef]?.trim()))
        throw Error(ref.name + ' · 未配置阅读口令 ' + (keyRef || 'keyRef'))
      seed ??= routeSeed(root)
      const token = tokenFor(seed, meta.id, access, listed)
      const payload = {
        ...info,
        html: render(),
        images: Array.from(images.values(), ({ mime, bytes }) => ({
          mime,
          data: bytes.toString('base64'),
        })),
      }
      const envelope = encrypted
        ? encrypt(payload, keys[keyRef], token)
        : { v: 1, mode: 'unlisted', payload }
      files.set(path.join(pages, 'public/bundles', token + '.json'), JSON.stringify(envelope))
      ref.url = '/read/?n=' + token
      if (!listed) continue
      note = { id: token, title: meta.title, url: ref.url, locked: true }
    } else {
      const url = '/' + [section, group, ...parts, stem].map(checked).join('/')
      if (routes.has(url)) throw Error('重复的文章路径 ' + url)
      routes.add(url)
      // Only visible, public Markdown and assets actually used by this build.
      sources.set(ref.name, Buffer.from(doc.original))
      const assets = []
      references[ref.name] = { id: meta.id, title: meta.title, assets }
      for (const [rel, { bytes }] of images) {
        const asset = path.relative(root, path.join(doc.folder, rel))
        sources.set(asset, bytes)
        assets.push(asset)
        files.set(path.join(pages, section, group, ...parts, rel), bytes)
      }
      note = { ...info, id: meta.id, url: url + '.html' }
      // A PDF is an optional companion for public, listed notes only.
      if (meta.pdf !== undefined) {
        if (typeof meta.pdf !== 'string' || !/^[a-z0-9-]+\.pdf$/.test(meta.pdf))
          throw Error('PDF 文件名请使用小写字母、数字和连字符 · ' + ref.name)
        const src = path.join(doc.folder, 'assets', meta.pdf)
        if (
          !fs.existsSync(src) ||
          !fs.lstatSync(src).isFile() ||
          fs.realpathSync(src) !== path.resolve(src)
        )
          throw Error('找不到同目录 assets 下的 PDF · ' + ref.name)
        const bytes = fs.readFileSync(src)
        if (bytes.subarray(0, 5).toString() !== '%PDF-') throw Error('无效 PDF · ' + ref.name)
        sources.set(path.relative(root, src), bytes)
        assets.push(path.relative(root, src))
        note.pdf = '/' + [section, group, ...parts, 'assets', meta.pdf].join('/')
        files.set(path.join(pages, 'public', note.pdf), bytes)
      }
      assets.sort()
      const quotes = JSON.stringify(
        Object.fromEntries(blocks.filter((b) => b.id.startsWith('p-')).map((b) => [b.id, b.text])),
      )
      note.blockKey = createHash('sha256').update(quotes).digest('hex')
      files.set(path.join(pages, 'public', 'paragraphs', note.blockKey + '.json'), quotes)
      ref.url = note.url
      index.push({ id: meta.id, blocks })
      files.set(path.join(pages, url + '.md'), page({ title: meta.title, noteId: meta.id }, body))
    }
    ids.add(note.id)
    if (!byGroup.has(group)) byGroup.set(group, [])
    byGroup.get(group).push(note)
  }
  // CI only receives the title and opaque link of *listed* protected notes.
  // Their payloads and the author's private tree remain on the authoring device.
  if (process.env.WONDERLAND_CLOUD && root === process.cwd()) {
    const { locked } = JSON.parse(fs.readFileSync(process.env.WONDERLAND_CLOUD, 'utf8'))
    for (const { group, id, title } of locked) {
      if (!/^[a-f0-9]{40}$/.test(id) || typeof title !== 'string' || ids.has(id))
        throw Error('Invalid protected link')
      if (!byGroup.has(group)) byGroup.set(group, [])
      byGroup.get(group).push({ id, title, url: '/read/?n=' + id, locked: true })
      ids.add(id)
    }
  }
  // Use the same visibility checks here and in the catalog passed to the cloud build.
  const visibleScopes = new Set(
    scopes.filter((s) => s.policy.access === 'public' && s.policy.listed).map((s) => s.name),
  )
  for (const section of catalog) {
    const { id, name, groups } = section
    if (section.showWhenEmpty && !visibleScopes.has(`content/${id}/_project.yml`))
      section.showWhenEmpty = false
    const category = { id, name, description: section.description, groups: [] }
    for (const g of groups) {
      if (g.showWhenEmpty && !visibleScopes.has(`content/${id}/${g.id}/_policy.yml`))
        g.showWhenEmpty = false
      if (g.mergeInto && !groups.some((target) => target.id === g.mergeInto && !target.mergeInto))
        throw Error('无效的合并目录 ' + g.mergeInto)
    }
    // Combine only the visible output. Source paths and access rules stay independent.
    for (const g of groups.filter((g) => !g.mergeInto)) {
      const sources = groups.filter((item) => item === g || item.mergeInto === g.id)
      const notes = sources.flatMap((item) => byGroup.get(item.id) || [])
      if (!notes.length && !sources.some((item) => item.showWhenEmpty === true)) continue
      notes.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))
      category.groups.push({ name: g.name, id: g.id, icon: g.icon, color: g.color, notes })
    }
    if (category.groups.length || section.showWhenEmpty === true) {
      categories.push(category)
      files.set(path.join(pages, id, 'index.md'), page({ title: name, section: id }))
    }
  }
  files.set(
    path.join(pages, 'about/index.md'),
    page({ title: '关于我', section: 'about', about: true }),
  )
  // Preserve bookmarks to the old calendar, including deployments below a subpath.
  files.set(
    path.join(pages, 'archives/index.md'),
    page({
      title: '写作足迹',
      head: [['meta', { 'http-equiv': 'refresh', content: '0;url=../about/#writing' }]],
      archive: true,
    }),
  )
  files.set(path.join(pages, 'index.md'), page({ title: '首页', home: true }))
  files.set(
    path.join(pages, 'read/index.md'),
    page({
      title: '分享笔记',
      shared: true,
      head: [
        ['meta', { name: 'robots', content: 'noindex,nofollow,noarchive' }],
        ['meta', { name: 'referrer', content: 'no-referrer' }],
      ],
    }),
  )
  files.set(path.join(pages, 'public', 'wonderland-index.json'), JSON.stringify(categories))
  return { files, categories, index, scopes, ids, sources, references, catalog }
}

export function collect(root = process.cwd(), snapshot) {
  const pages = path.join(root, 'docs/pages')
  const generated = path.join(root, 'docs/.vitepress/theme/generated')
  const { files, categories, index, scopes, ids, sources, references } = plan(root)
  snapshot?.(sources, references)
  if (fs.existsSync(pages))
    for (const name of fs.readdirSync(pages, { recursive: true })) {
      const file = path.join(pages, name)
      if (!files.has(file) && fs.lstatSync(file).isFile()) fs.unlinkSync(file)
    }
  for (const [file, body] of files) write(file, body)
  write(path.join(generated, 'catalog.json'), JSON.stringify(categories))
  write(path.join(generated, 'search.json'), JSON.stringify(index))
  localWrite(root, 'publish-report.json', JSON.stringify(scopes, null, 2))
  return { categories, index, scopes, ids }
}
