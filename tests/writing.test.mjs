import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writingStats, calendar } from '../docs/.vitepress/theme/writing.js'
import { catalogOf } from '../worker/api.mjs'

test('writing history counts only public notes by latest update, grouped by day and year', () => {
  const note = { updated: '2026-12-30', minutes: 4 }
  const { totals, grouped, years, minutes } = writingStats([
    note,
    { ...note, minutes: 8 },
    { ...note, locked: true },
    { ...note, unlisted: true },
    { ...note, shared: true },
    { ...note, updated: '2024-02-29' },
    { updated: '' },
  ])
  assert.deepEqual(years, [2024, 2026])
  assert.deepEqual(
    [...totals],
    [
      [2026, 2],
      [2024, 1],
    ],
  )
  assert.equal(minutes, 16)
  assert.equal(grouped.size, 2)
  assert.equal(grouped.get(note.updated).length, 2)
  assert.equal(writingStats([]).years.length, 0)
  assert.deepEqual(catalogOf([], []).get('@about'), { navigation: true })
  assert.deepEqual(catalogOf([], []).get('@archives'), { navigation: true })
})

test('mobile half-year calendars match the desktop year across leap days and week boundaries', () => {
  for (const y of [2024, 2025, 2026, 2028]) {
    const sample = y + '-12-30'
    const days = new Map([[sample, Array(7)]])
    const full = calendar(y, days)
    const halves = [calendar(y, days, 0, 6), calendar(y, days, 6, 12)]
    assert.equal(full.cells.length, y % 4 === 0 ? 366 : 365)
    assert.deepEqual(
      halves.flatMap((c) => c.cells.map((x) => x.date)),
      full.cells.map((x) => x.date),
    )
    assert.equal(full.months.length, 12)
    for (const grid of [full, ...halves]) {
      for (const cell of grid.cells) {
        assert.equal(cell.row, 2 + ((new Date(cell.date).getUTCDay() + 6) % 7))
        assert.ok(cell.col > 1 && cell.col <= grid.columns + 1)
        assert.equal(cell.level, cell.date === sample ? 4 : 0)
      }
    }
  }
})
