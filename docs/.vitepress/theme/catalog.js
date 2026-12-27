import categories from './generated/catalog.json'
export { categories }
export const notes = categories.flatMap((c) =>
  c.groups.flatMap((g) =>
    g.notes.map((n) => ({ ...n, group: g.name, groupId: g.id, category: c.name, section: c.id })),
  ),
)
export const recent = notes
  .filter((n) => !n.locked)
  .sort((a, b) => b.updated.localeCompare(a.updated))
