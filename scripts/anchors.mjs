import { createHash } from 'node:crypto'

// This rule runs on the same token sequence for both the index and the rendered pages.
export function anchors(md) {
  md.core.ruler.after('inline', 'wonderland-anchors', ({ tokens, env }) => {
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
