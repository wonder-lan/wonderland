// Treat an exact course name or shorthand as a scope, not a substring in prose.
// A space separates the optional course prefix from the actual search terms.
const aliases = {
  coa: ['计组', '组成原理', 'coa'],
  networks: ['计网', '计算机网络', 'cn'],
  algorithms: ['数构', '数据结构', '数据结构与算法', 'dsa'],
  systems: ['操作系统', 'os'],
  compilers: ['编译', '编译原理'],
  software: ['软工二', '软工2', 'se2'],
  databases: ['数据库', 'db', 'dbms'],
  cpp: ['cpp', 'c++'],
  soa: ['soa'],
  hci: ['hci', '人机交互'],
  testing: ['软测'],
  security: ['软安'],
  distributed: ['分布式', '分布式系统', 'dcs'],
}

function parseQuery(notes, query) {
  const q = query.trim().toLowerCase()
  for (const note of notes) {
    if (note.section !== 'courses') continue
    const name = note.group.toLowerCase()
    if (q === name || q.startsWith(name + ' '))
      return { course: note.groupId, term: q.slice(name.length).trim() }
  }
  const [first] = q.split(/\s+/)
  const course = Object.keys(aliases).find((id) => aliases[id].includes(first))
  return { course, term: course ? q.slice(first.length).trim() : q }
}

export function matches(notes, index, query, scope = '') {
  if (!query.trim()) return []
  const { course, term } = parseQuery(notes, query)
  const map = new Map(notes.map((n) => [n.id, n]))
  const titles = [],
    headings = [],
    paragraphs = [],
    groups = []
  for (const { id, blocks } of index) {
    const note = map.get(id)
    if (!note || note.locked || note.shared || note.unlisted) continue
    if (scope && (note.section !== 'courses' || note.groupId !== scope)) continue
    if (course && (note.section !== 'courses' || note.groupId !== course)) continue
    if (!term) {
      groups.push({ note, anchor: 'title' })
      continue
    }
    const titleMatch = note.title.toLowerCase().includes(term)
    if (titleMatch) titles.push({ note, anchor: 'title' })
    let section = ''
    let found = titleMatch
    for (const block of blocks) {
      const heading = block.tag.startsWith('h')
      if (heading) section = block.text
      const pos = block.text.toLowerCase().indexOf(term)
      if (pos < 0) continue
      found = true
      const end = pos + term.length
      const bucket = heading ? headings : paragraphs
      bucket.push({
        note,
        section: heading ? '' : section,
        anchor: block.id,
        before: (pos > 30 ? '…' : '') + block.text.slice(Math.max(0, pos - 30), pos),
        term: block.text.slice(pos, end),
        after: block.text.slice(end, end + 54) + (block.text.length > end + 54 ? '…' : ''),
      })
    }
    if (!found && note.group.toLowerCase().includes(term)) groups.push({ note, anchor: 'title' })
  }
  return [...titles, ...headings, ...paragraphs, ...groups]
}

export function groupMatches(hits) {
  const articles = new Map()
  for (const hit of hits) {
    if (!articles.has(hit.note.id)) articles.set(hit.note.id, [])
    articles.get(hit.note.id).push(hit)
  }
  return [...articles.values()]
}
