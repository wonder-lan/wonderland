export function writingStats(recent) {
  const list = recent.filter(
    (n) => !n.unlisted && !n.shared && !n.locked && /^\d{4}-\d{2}-\d{2}$/.test(n.updated),
  )
  const grouped = new Map()
  const totals = new Map()
  for (const note of list) {
    const date = note.updated,
      y = +date.slice(0, 4)
    totals.set(y, 1 + (totals.get(y) || 0))
    if (!grouped.has(date)) grouped.set(date, [])
    grouped.get(date).push(note)
  }
  const years = Array.from(totals.keys()).sort((a, b) => a - b)
  const minutes = list.reduce((n, note) => n + (note.minutes || 0), 0)
  return { list, grouped, totals, years, minutes }
}

export function calendar(year, grouped, start = 0, end = 12) {
  const from = Date.UTC(year, start, 1),
    to = Date.UTC(year, end, 1)
  const offset = (new Date(from).getUTCDay() + 6) % 7
  const columns = Math.ceil(((to - from) / 86400000 + offset) / 7),
    cells = [],
    months = []
  for (let ms = from, i = offset; ms < to; ms += 86400000, i++) {
    const dt = new Date(ms),
      date = dt.toISOString().slice(0, 10),
      count = grouped.get(date)?.length || 0
    const col = Math.floor(i / 7) + 2,
      row = (i % 7) + 2
    if (dt.getUTCDate() === 1) months.push({ col, month: dt.getUTCMonth() + 1 })
    cells.push({
      date,
      count,
      row,
      col,
      level: count > 6 ? 4 : count > 3 ? 3 : count > 1 ? 2 : count ? 1 : 0,
    })
  }
  return { columns, cells, months }
}
