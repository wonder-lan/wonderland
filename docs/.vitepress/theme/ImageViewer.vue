<script setup>
import { nextTick, onUnmounted, ref } from 'vue'
import { Minus, Plus, Maximize, X } from 'lucide-vue-next'

const modal = ref()
const frame = ref()
const image = ref()
const picture = ref(null)
const scale = ref(1)
const fitScale = ref(1)
const width = ref()
let drag

function open(source) {
  // Reuse the loaded asset, including the temporary Blob URL for unlocked notes.
  picture.value = { src: source.currentSrc || source.src, alt: source.alt }
  modal.value.showModal()
  window.addEventListener('resize', fit)
}
function clear() {
  window.removeEventListener('resize', fit)
  picture.value = null
  width.value = undefined
  drag = null
}
onUnmounted(clear)
defineExpose({ open })

function fit() {
  const img = image.value,
    box = frame.value
  if (!img?.naturalWidth || !img.naturalHeight) return
  fitScale.value = Math.min(
    1,
    box.clientWidth / img.naturalWidth,
    box.clientHeight / img.naturalHeight,
  )
  zoom(fitScale.value)
}
async function zoom(value, event) {
  const img = image.value,
    box = frame.value
  if (!img?.naturalWidth) return
  // Anchor image clicks to the chosen detail and button zooms to the viewport center.
  const rect = img.getBoundingClientRect()
  const x = event?.clientX ?? box.getBoundingClientRect().left + box.clientWidth / 2
  const y = event?.clientY ?? box.getBoundingClientRect().top + box.clientHeight / 2
  const fx = (x - rect.left) / rect.width,
    fy = (y - rect.top) / rect.height
  scale.value = Math.min(4, Math.max(fitScale.value, value))
  width.value = img.naturalWidth * scale.value
  await nextTick()
  const next = img.getBoundingClientRect()
  box.scrollBy(next.left + fx * next.width - x, next.top + fy * next.height - y)
}
function toggle(event) {
  if (drag?.moved) return
  if (scale.value > fitScale.value) fit()
  else zoom(fitScale.value < 1 ? 1 : 2, event)
}
function start(event) {
  drag = null
  // Touch devices use native panning in the scrollable frame.
  if (event.pointerType !== 'mouse' || event.button !== 0 || scale.value <= fitScale.value) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag = {
    x: event.clientX,
    y: event.clientY,
    left: frame.value.scrollLeft,
    top: frame.value.scrollTop,
  }
}
function move(event) {
  if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return
  const dx = drag.x - event.clientX,
    dy = drag.y - event.clientY
  if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
  if (drag.moved) frame.value.scrollTo(drag.left + dx, drag.top + dy)
}
function key(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === '+' || event.key === '=') zoom(scale.value * 1.5)
  else if (event.key === '-') zoom(scale.value / 1.5)
  else if (event.key === '0') fit()
}
</script>

<template>
  <dialog
    ref="modal"
    class="image-viewer"
    aria-label="查看原图"
    @close="clear"
    @click.self="modal.close()"
    @keydown.stop="key"
  >
    <button
      class="viewer-close"
      aria-label="关闭图片"
      data-tip="关闭图片"
      autofocus
      @click="modal.close()"
    >
      <X />
    </button>
    <div ref="frame" class="viewer-frame" tabindex="0" @click.self="modal.close()">
      <img
        v-if="picture"
        ref="image"
        :src="picture.src"
        :alt="picture.alt"
        :style="{ width: width ? width + 'px' : null }"
        :class="{ enlarged: scale > fitScale }"
        draggable="false"
        @load="fit"
        @pointerdown="start"
        @pointermove="move"
        @click="toggle"
      />
    </div>
    <div class="viewer-tools" role="group" aria-label="缩放图片">
      <button
        aria-label="缩小"
        data-tip="缩小"
        :disabled="scale <= fitScale"
        @click="zoom(scale / 1.5)"
      >
        <Minus />
      </button>
      <output aria-label="缩放比例">{{ Math.round(scale * 100) }}%</output>
      <button aria-label="放大" data-tip="放大" :disabled="scale >= 4" @click="zoom(scale * 1.5)">
        <Plus />
      </button>
      <button class="actual-size" data-tip="原图大小" @click="zoom(1)">原图</button>
      <button aria-label="适应屏幕" data-tip="适应屏幕" @click="fit"><Maximize /></button>
    </div>
  </dialog>
</template>

<style>
article img[aria-haspopup='dialog'] {
  cursor: zoom-in;
}
.image-viewer {
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  background: transparent;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  overflow: hidden;
  overscroll-behavior: contain;
}
.image-viewer::backdrop {
  background: rgb(8 29 33 / 89%);
}
.viewer-frame {
  position: absolute;
  inset: max(64px, calc(56px + env(safe-area-inset-top))) 2vw
    calc(80px + env(safe-area-inset-bottom));
  display: flex;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #e7fffa73 transparent;
  overscroll-behavior: contain;
}
.viewer-frame img {
  margin: auto;
  flex: none;
  max-width: none;
  height: auto;
  user-select: none;
  cursor: zoom-in;
}
.viewer-frame img.enlarged {
  cursor: grab;
}
.viewer-frame img.enlarged:active {
  cursor: grabbing;
}
.viewer-close,
.viewer-tools {
  position: absolute;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: 40px;
  color: var(--ink);
  box-shadow: 0 4px 25px #041e2424;
}
.viewer-close {
  top: calc(12px + env(safe-area-inset-top));
  right: max(14px, 2vw);
}
.viewer-tools {
  display: flex;
  align-items: center;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(16px + env(safe-area-inset-bottom));
  padding: 2px;
  font-size: 14px;
  font-weight: 550;
}
.image-viewer button {
  width: 42px;
  height: 42px;
  border-radius: 50%;
}
.image-viewer button:enabled:hover {
  background: var(--soft);
  color: var(--brand);
}
.viewer-tools .actual-size {
  width: 58px;
  border-radius: 20px;
}
.viewer-tools output {
  text-align: center;
  min-width: 50px;
  font-variant-numeric: tabular-nums;
}
</style>
