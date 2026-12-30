import { defineConfig } from 'vitepress'
import { inlineHomeStyles, preloadPageAssets, skipEmptyIcons } from '../../scripts/page-assets.mjs'
import { anchors } from '../../scripts/anchors.mjs'
import { localApi } from '../../scripts/social.mjs'
import fs from 'node:fs'
import path from 'node:path'
const base = process.env.SITE_BASE || '/'
if (!/^\/(?:[\w.-]+\/)*$/.test(base)) throw Error('SITE_BASE 必须以 / 开头和结尾')
export default defineConfig({
  base,
  srcDir: 'pages',
  title: 'wonderland',
  lang: 'zh-CN',
  description: '课程笔记、专题整理与个人随笔',
  appearance: true,
  scrollOffset: 106,
  // Visible directory links can otherwise download many unrelated lecture chunks.
  router: { prefetchLinks: false },
  transformHead: preloadPageAssets,
  transformHtml: inlineHomeStyles,
  buildEnd: skipEmptyIcons,
  markdown: {
    // Braces and generic types in course notes are literal text.
    attrs: { disable: true },
    config(md) {
      md.set({ html: false })
      md.use(anchors)
    },
    anchor: { permalink: false },
  },
  head: [
    [
      'link',
      {
        rel: 'icon',
        href:
          'data:image/svg+xml,' +
          encodeURIComponent(
            fs.readFileSync(path.resolve('docs/.vitepress/theme/art/b612.svg'), 'utf8'),
          ),
      },
    ],
  ],
  vite: {
    build: {
      // Only the home HTML should pay for the two inline previews.
      assetsInlineLimit(file) {
        if (/lake-(wide|tall)-preview\.webp$/.test(file)) return false
      },
    },
    define: {
      __WONDERLAND_EDITOR__: JSON.stringify(
        process.argv[2] === 'dev'
          ? 'http://127.0.0.1:' + Number(process.env.MANAGE_PORT || 5180) + '/'
          : null,
      ),
    },
    server: {
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/.local/**',
          '**/private/**',
          '**/content/**',
          '**/scripts/manage/**',
        ],
      },
    },
    plugins: [
      {
        name: 'wonderland-dev-api',
        configureServer(server) {
          server.middlewares.use(localApi(Number(process.env.PORT || 5173)))
        },
      },
    ],
  },
})
