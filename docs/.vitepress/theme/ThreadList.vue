<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { linkHighlights, prioritizeThreads } from './selection.js'

const props = defineProps({ article: Object, threads: { type: Array, required: true } })
defineEmits(['open', 'locate'])
const list = ref()
const visible = shallowRef(new Set())
const ordered = computed(() => prioritizeThreads(props.threads, visible.value))
let resize

onMounted(() => {
  const header = document.querySelector('.site-header')
  const inset = ref(header.offsetHeight)
  resize = new ResizeObserver(() => (inset.value = header.offsetHeight))
  resize.observe(header)

  // Repainting annotations replaces the mark nodes, even when only a reply changed.
  watch(
    [() => props.article, () => props.threads, inset],
    ([article, , top], _, cleanup) => {
      const marks = Array.from(article.querySelectorAll('mark[data-thread]'))
      if (!marks.length) {
        visible.value = new Set()
        return
      }
      const unlink = linkHighlights(marks, list.value)
      const seen = new Set()
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) seen.add(entry.target)
            else seen.delete(entry.target)
          }
          // Callback order depends on scroll direction. Read the DOM order instead.
          visible.value = new Set(marks.filter((m) => seen.has(m)).map((m) => m.dataset.thread))
        },
        { rootMargin: '-' + top + 'px 0px 0px' },
      )
      for (const mark of marks) observer.observe(mark)
      cleanup(() => {
        unlink()
        observer.disconnect()
        observer.takeRecords()
      })
    },
    { immediate: true, flush: 'post' },
  )
})
onUnmounted(() => resize.disconnect())

// A manual scroll through comments lasts until the first visible passage changes.
watch(
  () => visible.value.values().next().value,
  (first) => {
    if (first) list.value.scrollTop = 0
  },
  { flush: 'post' },
)
</script>

<template>
  <div ref="list" class="thread-list">
    <div
      v-for="thread in ordered"
      :key="thread.id"
      class="thread"
      :data-thread="thread.id"
      :class="{ 'in-view': visible.has(thread.id) }"
    >
      <button
        type="button"
        class="thread-quote"
        :aria-label="'定位原文：' + thread.quote"
        @click="$emit('locate', thread)"
      >
        <q>{{ thread.quote }}</q>
      </button>
      <button
        type="button"
        class="thread-message"
        aria-haspopup="dialog"
        :aria-label="'展开讨论：' + thread.messages.at(-1).text"
        @click="$emit('open', thread)"
      >
        {{ thread.messages.at(-1).text }}
      </button>
    </div>
  </div>
</template>
