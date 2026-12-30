import { test } from 'node:test'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import { anchors } from '../scripts/anchors.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { preloadPageAssets, skipEmptyIcons } from '../scripts/page-assets.mjs'

test('preloads use the built URLs, with disjoint cover images and page-specific fonts', () => {
  const assets = [
    'lake-wide.ab-c.webp',
    'lake-tall.de_f.webp',
    'montserrat-latin-wght-normal.abc.woff2',
    'instrument-serif-latin-400-italic.def.woff2',
    'instrument-serif-latin-400-normal.ghi.woff2',
  ].map((file) => '/site/assets/' + file)
  const links = (frontmatter) =>
    preloadPageAssets({ pageData: { frontmatter }, assets }).map(([, props]) => props)
  const home = links({ home: true })
  assert.deepEqual(
    home.filter((l) => l.as === 'image').map((l) => [l.href, l.media, l.fetchpriority]),
    [
      [assets[0], '(orientation: landscape)', 'high'],
      [assets[1], '(orientation: portrait)', 'high'],
    ],
  )
  assert.deepEqual(
    home.filter((l) => l.as === 'font').map((l) => l.href),
    [assets[4], assets[3]],
  )
  for (const section of [{ section: 'courses' }, { noteId: 'one' }, { about: true }]) {
    const inner = links(section)
    assert.ok(inner.every((l) => l.as === 'font' && l.crossorigin === 'anonymous'))
    assert.deepEqual(
      inner.map((l) => l.href),
      section.about ? [assets[2], assets[4], assets[3]] : [assets[2], assets[4]],
    )
  }
})

test('only an opening illustration is prioritized and its intrinsic size is preserved', () => {
  const md = new MarkdownIt().use(anchors)
  const picture = '![讲义](./assets/one.png "=480x300")'
  for (const start of ['', '## 课程信息\n\n']) {
    const html = md.render(start + picture + '\n\n' + picture)
    assert.match(
      html,
      /width="480" height="300" loading="eager" fetchpriority="high" decoding="async"/,
    )
    assert.equal(html.match(/fetchpriority="high"/g).length, 1)
    assert.equal(html.match(/loading="lazy"/g).length, 1)
  }
  assert.match(md.render('正文\n\n' + picture), /loading="lazy"/)
  assert.match(md.render('更多内容 ' + picture), /loading="lazy"/)
})

test('remove only the empty icon stylesheet link and respect the deployment base', (t) => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-icons-'))
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }))
  const opts = { outDir, site: { base: '/test/' }, pages: ['index.md'] }
  const link = '<link rel="preload stylesheet" href="/test/vp-icons.css" as="style">'
  const html = '<head>' + link + '</head><body>示例</body>'
  const icons = path.join(outDir, 'vp-icons.css')
  const files = ['index.html', '404.html'].map((file) => path.join(outDir, file))
  for (const file of files) fs.writeFileSync(file, html)
  fs.writeFileSync(icons, '.vpi-social{display:inline}')
  skipEmptyIcons(opts)
  for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), html)
  fs.writeFileSync(icons, '')
  skipEmptyIcons(opts)
  for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), html.replace(link, ''))
})
