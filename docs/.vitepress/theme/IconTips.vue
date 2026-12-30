<script setup>
import { ref, shallowRef, onMounted, onUnmounted, nextTick } from 'vue'

// Use the accessible names already on icon buttons. A data-tip can provide a
// more specific action, e.g. which color scheme will become active.
const selector = '[data-tip], .icon[aria-label], .identity[aria-label]'
const anchor = shallowRef(null)
const bubble = ref()
const position = ref()
const shortcut = ref('')
let pending, timer

function dismiss() {
  clearTimeout(timer)
  pending = null
  anchor.value = null
}
function present(event) {
  const keyboard = event.type === 'focusin'
  const el = event.target.closest(selector)
  if (!el || el.disabled || event.pointerType === 'touch') return
  if (keyboard && !el.matches(':focus-visible')) return
  if (anchor.value === el || pending === el) return
  dismiss()
  pending = el
  const isDay = el.hasAttribute('data-date')
  timer = setTimeout(
    async () => {
      if (!el.isConnected || !el.getClientRects().length) return dismiss()
      anchor.value = el
      position.value = { visibility: 'hidden', top: 0, left: 0 }
      await nextTick()
      if (anchor.value !== el || !bubble.value) return
      const box = el.getBoundingClientRect()
      const { width, height } = bubble.value.getBoundingClientRect()
      const center = box.left + box.width / 2
      const card = isDay && el.closest('.almanac')?.getBoundingClientRect()
      let minLeft = 8
      let maxLeft = document.documentElement.clientWidth - width - 8
      if (card && card.width >= width + 8) {
        minLeft = Math.max(minLeft, card.left + 4)
        maxLeft = Math.min(maxLeft, card.right - width - 4)
      }
      const left = Math.max(minLeft, Math.min(center - width / 2, maxLeft))
      // Keep the active cell clear of both the bubble and the sticky navigation.
      const header = isDay ? document.querySelector('.site-header') : null
      const minTop = (header?.getBoundingClientRect().bottom ?? 0) + 8
      const maxTop = innerHeight - height - 8
      const above =
        box.top - height - 7 >= minTop &&
        (isDay || el.closest('.code-bar') || box.bottom + 7 > maxTop)
      const top = above ? box.top - height - 7 : box.bottom + 7
      position.value = {
        left: left + 'px',
        top: Math.max(8, Math.min(top, maxTop)) + 'px',
        '--pointer': Math.max(12, Math.min(width - 12, center - left)) + 'px',
        '--rotation': above ? '225deg' : '45deg',
        '--edge': above ? '100%' : '0%',
      }
    },
    keyboard || isDay ? 0 : 270,
  )
}
function leave(event) {
  if (!pending?.contains(event.target)) return
  if (event.relatedTarget instanceof Node && pending.contains(event.relatedTarget)) return
  dismiss()
}
function onKey(event) {
  if (
    event.key === 'Escape' ||
    event.key === 'Enter' ||
    event.key === ' ' ||
    event.ctrlKey ||
    event.metaKey
  )
    dismiss()
}
const listeners = {
  pointerover: present,
  pointerout: leave,
  focusin: present,
  focusout: leave,
  pointerdown: dismiss,
  click: dismiss,
  scroll: dismiss,
  keydown: onKey,
}
onMounted(() => {
  shortcut.value = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
  for (const [type, fn] of Object.entries(listeners)) document.addEventListener(type, fn, true)
  window.addEventListener('resize', dismiss)
})
onUnmounted(() => {
  dismiss()
  for (const [type, fn] of Object.entries(listeners)) document.removeEventListener(type, fn, true)
  window.removeEventListener('resize', dismiss)
})
</script>
<template>
  <!-- Keep viewport coordinates outside filtered cards and dialog hints in the top layer. -->
  <Teleport v-if="anchor" :to="anchor.closest('dialog') || 'body'">
    <div
      ref="bubble"
      class="icon-tip"
      :class="{ 'date-tip': anchor.hasAttribute('data-date') }"
      :style="position"
      aria-hidden="true"
    >
      {{ anchor.dataset.tip || anchor.getAttribute('aria-label') }}
      <kbd v-if="anchor.classList.contains('finder')">{{ shortcut }}</kbd>
    </div>
  </Teleport>
</template>
<style>
.icon-tip {
  --tip-bg: #e9f4fa;
  --tip-line: #b8d1df;
  --tip-ink: #1c4153;
  --tip-shadow: #10344e21;
  position: fixed;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: calc(100vw - 16px);
  overflow-wrap: anywhere;
  pointer-events: none;
  padding: 8px 13px;
  color: var(--tip-ink);
  background: var(--tip-bg);
  border: 1px solid var(--tip-line);
  border-radius: 11px;
  box-shadow: 0 4px 16px var(--tip-shadow);
  font:
    520 13px/1.5 var(--display),
    'PingFang SC',
    'Microsoft YaHei',
    'Noto Sans CJK SC',
    sans-serif;
  letter-spacing: 0.03em;
}
.dark .icon-tip {
  --tip-bg: #1c3749;
  --tip-line: #48697c;
  --tip-ink: #e3f2fa;
  --tip-shadow: #04131f4d;
}
.icon-tip::before {
  position: absolute;
  content: '';
  width: 8px;
  height: 8px;
  left: var(--pointer);
  top: var(--edge);
  background: var(--tip-bg);
  border-top: 1px solid var(--tip-line);
  border-left: 1px solid var(--tip-line);
  transform: translate(-50%, -50%) rotate(var(--rotation));
}
.icon-tip kbd {
  color: color-mix(in srgb, var(--tip-ink) 78%, var(--tip-bg));
}
@media (prefers-reduced-motion: no-preference) {
  .icon-tip:not(.date-tip) {
    animation: tip-in 0.14s ease-out;
  }
  @keyframes tip-in {
    from {
      opacity: 0;
    }
  }
}
</style>
