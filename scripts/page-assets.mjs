import fs from 'node:fs'
import path from 'node:path'

// VitePress passes the emitted paths including the base URL and Vite content hashes.
export function preloadPageAssets({ pageData, assets }) {
  const { home, about, archive } = pageData.frontmatter
  if (archive || pageData.isNotFound) return []
  const links = []
  function preload(name, attrs) {
    // Rollup can deduplicate an illustration with an identical article asset.
    // Let the stylesheet resolve it if the emitted name is missing or ambiguous.
    const matches = assets.filter((file) => path.basename(file).startsWith(name + '.'))
    if (matches.length !== 1) return
    const [href] = matches
    links.push(['link', { rel: 'preload', href, ...attrs }])
  }
  if (home) {
    // Match the lake-print container query, including the square portrait case.
    for (const [image, orientation] of [
      ['lake-wide', 'landscape'],
      ['lake-tall', 'portrait'],
    ]) {
      preload(image, {
        as: 'image',
        type: 'image/webp',
        media: '(orientation: ' + orientation + ')',
        fetchpriority: 'high',
      })
    }
  }
  const font = { as: 'font', type: 'font/woff2', crossorigin: 'anonymous' }
  if (!home) preload('montserrat-latin-wght-normal', font)
  preload('instrument-serif-latin-400-normal', font)
  if (home || about) preload('instrument-serif-latin-400-italic', font)
  return links
}

// The custom theme uses inline SVGs. Keep the stylesheet if a future build uses
// VitePress social icons, which are collected only after all pages are rendered.
export function skipEmptyIcons({ outDir, site, pages }) {
  const icons = path.join(outDir, 'vp-icons.css')
  if (!fs.existsSync(icons) || fs.statSync(icons).size) return
  const link = '<link rel="preload stylesheet" href="' + site.base + 'vp-icons.css" as="style">'
  for (const page of new Set(['404.md', ...pages])) {
    const file = path.join(outDir, page.replace(/\.md$/, '.html'))
    const html = fs.readFileSync(file, 'utf8')
    if (html.includes(link)) fs.writeFileSync(file, html.replace(link, ''))
  }
}
