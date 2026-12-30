import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'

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

// Read Vite's output so CSS order, media/container queries, hashed URLs and the
// deployment base are the same on first paint and after the full stylesheet loads.
function coverCSS(css, content) {
  const visible = content.replace(/<dialog\b[^]*?<\/dialog>/g, '')
  const classes = new Set([
    'dark',
    'still',
    'animated',
    'gathering',
    'movement',
    'signed',
    'lake-leave-active',
    'lake-leave-to',
  ])
  for (const [, list] of visible.matchAll(/class="([^"]+)"/g)) {
    for (const name of list.split(/\s+/)) classes.add(name)
  }
  function onCover(selector) {
    // The floating tools share :is(.cover-tools, .browsing) with interior pages.
    if (selector.includes('.cover-tools')) return true
    if (/^article\b|\[data-section/.test(selector)) return false
    return [...selector.matchAll(/\.([\w-]+)/g)].every(([, name]) => classes.has(name))
  }
  const sheet = postcss.parse(css)
  sheet.walkRules((rule) => {
    if (rule.parent.name !== 'keyframes' && !rule.selectors.some(onCover)) rule.remove()
  })
  sheet.walkAtRules((rule) => {
    if (rule.name === 'font-face' && !/Instrument Serif|Bricolage Grotesque/.test(rule.toString()))
      rule.remove()
    else if (!rule.nodes?.length) rule.remove()
  })
  const previews = ['wide', 'tall'].map((shape) => {
    const file = new URL(
      '../docs/.vitepress/theme/art/lake-' + shape + '-preview.webp',
      import.meta.url,
    )
    return (
      '--preview-' + shape + ':url(data:image/webp;base64,' + fs.readFileSync(file, 'base64') + ')'
    )
  })
  return ':root{' + previews.join(';') + '}' + sheet.toString()
}

export function inlineHomeStyles(html, filename, { pageData, siteConfig, siteData, content }) {
  if (!pageData.frontmatter.home) return html
  const prefix = siteData.base + siteConfig.assetsDir + '/'
  return html.replace(
    /<link rel="preload stylesheet" href="([^"]+\.css)" as="style">/g,
    (link, href) => {
      if (!href.startsWith(prefix)) return link
      const file = path.join(siteConfig.outDir, href.slice(siteData.base.length))
      const critical = coverCSS(fs.readFileSync(file, 'utf8'), content)
      const deferred =
        '<link rel="preload" as="style" href="' +
        href +
        '" onload="this.onload=null;this.rel=\'stylesheet\'">'
      return (
        '<style id="cover-css">' +
        critical +
        '</style>\n    ' +
        deferred +
        '\n    <noscript>' +
        link +
        '</noscript>'
      )
    },
  )
}
