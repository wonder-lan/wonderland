import { ref, shallowReactive, onMounted, onBeforeUnmount } from 'vue'

export const readingHistory = shallowReactive(new Map())
const prefix = 'wonderland:recent:v1:' + (import.meta.env?.BASE_URL || '/') + ':'

export function isPublic(note) {
  return !note.locked && !note.unlisted && !note.shared
}

export function progressAt(y, bottom, height) {
  const end = bottom - height
  if (end <= 0 || y >= end - 2) return 100
  return Math.min(99, Math.round((Math.max(0, y) / end) * 100))
}

// Search needs only the opening time. Progress lives for this page view only.
function load(id) {
  try {
    const time = Number(localStorage.getItem(prefix + id))
    if (Number.isSafeInteger(time) && time > 0) readingHistory.set(id, time)
    else readingHistory.delete(id)
  } catch {}
}

export function useReadingHistory(notes) {
  const ids = new Set(notes.filter(isPublic).map((n) => n.id))
  function sync(event) {
    if (!event.key) readingHistory.clear()
    else if (event.key.startsWith(prefix)) {
      const id = event.key.slice(prefix.length)
      if (ids.has(id)) load(id)
    }
  }
  onMounted(() => {
    ids.forEach(load)
    window.addEventListener('storage', sync)
  })
  onBeforeUnmount(() => window.removeEventListener('storage', sync))
}

export function useReaderProgress(note, article) {
  const progress = ref(0)
  const hideNav = ref(false)
  let frame, observer, lastY = 0
  function measure() {
    frame = null
    const y = Math.max(0, window.scrollY)
    const bottom = article.value.getBoundingClientRect().bottom + window.scrollY
    progress.value = progressAt(y, bottom, innerHeight)
    if (y <= 100 || y < lastY - 5) hideNav.value = false
    else if (y > lastY + 5) hideNav.value = true
    if (Math.abs(y - lastY) > 5) lastY = y
  }
  function update() {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  onMounted(() => {
    if (isPublic(note)) {
      const time = Date.now()
      readingHistory.set(note.id, time)
      try {
        localStorage.setItem(prefix + note.id, String(time))
      } catch {}
    }
    observer = new ResizeObserver(update)
    observer.observe(article.value)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, { passive: true })
    update()
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  })
  return { progress, hideNav }
}
