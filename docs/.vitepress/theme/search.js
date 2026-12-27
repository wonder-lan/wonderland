export function matches(notes, index, query) {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const map = new Map(notes.map((n) => [n.id, n]))
  const results = []
  for (const { id, blocks } of index) {
    const note = map.get(id)
    if (!note) continue
    let section = ''
    const start = results.length
    for (const block of blocks) {
      if (block.tag.startsWith('h')) section = block.text
      const pos = block.text.toLowerCase().indexOf(q)
      if (pos < 0) continue
      results.push({
        note,
        section,
        anchor: block.id,
        before: (pos > 30 ? '…' : '') + block.text.slice(Math.max(0, pos - 30), pos),
        term: block.text.slice(pos, pos + q.length),
        after:
          block.text.slice(pos + q.length, pos + q.length + 54) +
          (block.text.length > pos + q.length + 54 ? '…' : ''),
      })
    }
    if (start === results.length && (note.title + ' ' + note.group).toLowerCase().includes(q))
      results.push({ note, anchor: 'title', before: '标题或目录匹配', term: '', after: '' })
  }
  return results
}
