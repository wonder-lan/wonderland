// Keep the original order for the full discussion and any offscreen or detached quotes.
export function prioritizeThreads(threads, visibleIds) {
  if (!visibleIds.size) return threads
  const remaining = new Map(threads.map((thread) => [thread.id, thread]))
  const current = []
  for (const id of visibleIds) {
    if (!remaining.has(id)) continue
    current.push(remaining.get(id))
    remaining.delete(id)
  }
  return current.concat([...remaining.values()])
}

// Marks are created in Markdown, while Vue owns the keyed rows. Bind by ID so
// duplicate quotes and changes to the order of the sidebar never cross-link.
export function linkHighlights(marks, list) {
  const rows = new Map(Array.from(list.children, (row) => [row.dataset.thread, row]))
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const canHover = window.matchMedia('(any-hover: hover)').matches
  let active = []
  function clear() {
    for (const el of active) el.removeAttribute('data-linked')
    active = []
  }
  for (const mark of marks) {
    const row = rows.get(mark.dataset.thread)
    if (!row) continue
    function highlight(source) {
      clear()
      active = [mark, row]
      for (const el of active) el.setAttribute('data-linked', '')
      // Only move the comment list, never the document, when hovering text.
      if (source !== mark || list.scrollHeight <= list.clientHeight) return
      const box = list.getBoundingClientRect()
      const item = row.getBoundingClientRect()
      if (item.top < box.top || item.height > box.height) list.scrollTop += item.top - box.top
      else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom
    }
    function enter(event) {
      if (event.pointerType === 'touch') return
      if (event.type === 'focusin' && !event.target.matches(':focus-visible')) return
      highlight(event.currentTarget)
    }
    function leave(event) {
      if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))
        return
      if (active[0] === mark) clear()
    }
    for (const el of [mark, row]) {
      el.addEventListener('pointerenter', enter, options)
      el.addEventListener('pointerleave', leave, options)
      el.addEventListener('focusin', enter, options)
      el.addEventListener('focusout', leave, options)
      // A sync may replace the mark while the pointer is still over the same row.
      if (canHover && el.matches(':hover')) highlight(el)
    }
  }
  return () => {
    controller.abort()
    clear()
  }
}

// Store offsets against the original paragraph, independent of any existing highlights.
export function choose(root) {
  const s = window.getSelection()
  if (
    !s?.rangeCount ||
    s.isCollapsed ||
    !root?.contains(s.anchorNode) ||
    !root.contains(s.focusNode)
  )
    return
  const range = s.getRangeAt(0),
    raw = s.toString(),
    quote = raw.trim()
  if (!quote) return
  const block = range.startContainer.parentElement?.closest('[id^="p-"]')
  if (
    !block ||
    !block.contains(range.endContainer) ||
    quote.length > 240 ||
    range.startContainer !== range.endContainer ||
    range.startContainer.parentElement.closest('mark,code,a')
  )
    return { error: '请在同一段普通文字中选择不超过 240 字的短句。' }
  const previous = document.createRange()
  previous.selectNodeContents(block)
  previous.setEnd(range.startContainer, range.startOffset)
  const start = previous.toString().length + raw.indexOf(quote)
  const box = range.getBoundingClientRect()
  return {
    thread: { id: crypto.randomUUID(), block: block.id, start, quote, messages: [] },
    style: {
      top: `max(64px, calc(${box.top}px - var(--pill-height) - 8px))`,
      left: Math.min(innerWidth - 80, Math.max(80, box.x + box.width / 2)) + 'px',
    },
  }
}
export function paint(root, threads, show) {
  for (const mark of root.querySelectorAll('mark[data-thread]')) {
    const parent = mark.parentNode
    mark.replaceWith(document.createTextNode(mark.textContent))
    parent.normalize()
  }
  for (const t of threads) {
    const block = document.getElementById(t.block)
    if (!block || !root.contains(block)) continue
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    let pos = t.start
    while (walker.nextNode()) {
      const text = walker.currentNode
      if (pos >= text.length) {
        pos -= text.length
        continue
      }
      if (
        text.parentElement.closest('mark') ||
        text.data.slice(pos, pos + t.quote.length) !== t.quote
      )
        break
      const range = document.createRange()
      range.setStart(text, pos)
      range.setEnd(text, pos + t.quote.length)
      const mark = document.createElement('mark')
      mark.tabIndex = 0
      mark.dataset.thread = t.id
      mark.setAttribute('role', 'button')
      mark.setAttribute('aria-haspopup', 'dialog')
      mark.setAttribute('aria-label', t.quote + '，' + t.messages.length + ' 条评论')
      mark.onclick = () => show(t)
      mark.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          show(t)
        }
      }
      range.surroundContents(mark)
      break
    }
  }
}
