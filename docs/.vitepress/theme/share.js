// Only regular catalog pages have public permalinks. Never copy the active
// browser URL, which can contain login parameters, a search hit or a read token.
export function shareData(note) {
  if (note.shared || note.locked || note.unlisted || !note.url) return null
  const path = note.url.split(/[?#]/, 1)[0]
  if (!/^\/(courses|research|essays)\/(?:[a-z0-9-]+\/)+[a-z0-9-]+\.html$/.test(path)) return null
  return { title: note.title, url: 'https://wonder-lan.github.io' + path }
}

export function canShare(nav, data) {
  try {
    return !!data && typeof nav.share === 'function' && (!nav.canShare || nav.canShare(data))
  } catch {
    return false
  }
}
