import { codeBlocks } from './code-blocks.mjs'
import { createHash } from 'node:crypto'
import texmath from 'markdown-it-texmath'
import katex from 'katex'

// This rule runs on the same token sequence for both the index and the rendered pages.
export function anchors(md) {
  md.use(codeBlocks)
  md.use(texmath, { engine: katex, delimiters: 'dollars' })
  // Render standard elements so Vue leaves math and its accessible MathML intact.
  for (const rule of ['math_inline', 'math_inline_double', 'math_block', 'math_block_eqno']) {
    md.renderer.rules[rule] = (tokens, i) => {
      const formula = tokens[i]
      const displayMode = rule !== 'math_inline'
      const html = katex.renderToString(formula.content, {
        displayMode,
        trust: false,
        strict: false,
        throwOnError: false,
      })
      const number = rule === 'math_block_eqno' ? '(' + md.utils.escapeHtml(formula.info) + ')' : ''
      return '<span v-pre>' + html + number + '</span>'
    }
  }
  // Preserve intrinsic sizes on lazy-loaded scans, including on deep links.
  const image = md.renderer.rules.image
  md.renderer.rules.image = (tokens, index, ...rest) => {
    const token = tokens[index]
    const dimensions = token.attrGet('title')?.match(/^=(\d+)x(\d+)$/)
    if (dimensions) {
      token.attrSet('width', dimensions[1])
      token.attrSet('height', dimensions[2])
      token.attrs.splice(token.attrIndex('title'), 1)
    }
    const lead = token.meta?.leadImage && !token.attrGet('data-picture')
    token.attrSet('loading', lead ? 'eager' : 'lazy')
    if (lead) token.attrSet('fetchpriority', 'high')
    token.attrSet('decoding', 'async')
    return image(tokens, index, ...rest)
  }
  md.core.ruler.after('inline', 'wonderland-anchors', ({ tokens, env }) => {
    // Only promote an opening illustration (optionally following a heading).
    // A first image far down a text-heavy chapter must stay lazy.
    const start = tokens[0]?.type === 'heading_open' ? 3 : 0
    const first = tokens[start + 1]?.children?.[0]
    if (tokens[start]?.type === 'paragraph_open' && first?.type === 'image') {
      first.meta = { ...first.meta, leadImage: true }
    }
    const seen = new Map()
    for (let i = 1; i < tokens.length; i++) {
      const inline = tokens[i],
        parent = tokens[i - 1]
      if (inline.type !== 'inline' || !['paragraph_open', 'heading_open'].includes(parent.type))
        continue
      const value = inline.children
        .filter((t) => ['text', 'code_inline', 'softbreak', 'hardbreak'].includes(t.type))
        .map((t) => (t.type.endsWith('break') ? ' ' : t.content))
        .join('')
        .trim()
      if (!value) continue
      const tag = parent.type === 'heading_open' ? 'h' : 'p'
      const stem = tag + '-' + createHash('sha256').update(value).digest('hex').slice(0, 12)
      const n = (seen.get(stem) || 0) + 1
      seen.set(stem, n)
      const id = n === 1 ? stem : stem + '-' + n
      // Tight Markdown lists don't emit <p>, so put their anchor on <li>.
      const target =
        parent.hidden && tokens[i - 2]?.type === 'list_item_open' ? tokens[i - 2] : parent
      if (target.hidden) continue
      target.attrSet('id', id)
      env?.wonderlandIndex?.push({ id, text: value, tag: target.tag })
    }
  })
}
