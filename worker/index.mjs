import catalog from '../.local/worker-catalog.json' with { type: 'json' }
import { catalogOf, handle } from './api.mjs'

// Only the public, content-addressed paragraph map of the quoted article
// is needed for a new highlight. A reply or a read never fetches the text.
const notes = catalogOf(catalog, [])
for (const section of catalog) {
  for (const group of section.groups) {
    for (const { id, locked, blockKey } of group.notes) {
      if (locked) continue
      if (!/^[a-f0-9]{64}$/.test(blockKey)) throw Error('Invalid paragraph index')
      notes.get(id).lookup = async (block) => {
        const response = await fetch(
          'https://wonder-lan.github.io/paragraphs/' + blockKey + '.json',
          {
            redirect: 'error',
            cf: { cacheTtl: 3600 },
          },
        )
        if (!response.ok) throw Error('Paragraph index unavailable')
        const data = await response.json()
        return Object.hasOwn(data, block) ? data[block] : undefined
      }
    }
  }
}
export default {
  fetch(request, env) {
    return handle(request, env, notes)
  },
}
