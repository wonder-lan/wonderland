import catalog from '../docs/.vitepress/theme/generated/catalog.json' with { type: 'json' }
import search from '../docs/.vitepress/theme/generated/search.json' with { type: 'json' }
import { catalogOf, handle } from './api.mjs'
const notes = catalogOf(catalog, search)
export default {
  fetch(request, env) {
    return handle(request, env, notes)
  },
}
