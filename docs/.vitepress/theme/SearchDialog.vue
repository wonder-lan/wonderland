<script setup>
import { useRouter, withBase } from 'vitepress'
import { ref, shallowRef, computed, watch, nextTick } from 'vue'
import { Search, X, CornerDownLeft, Hash, FileText, ChevronDown } from 'lucide-vue-next'
import { categories, recent } from './catalog.js'
import { matches, groupMatches } from './search.js'
import { readingHistory } from './reading.js'

const router = useRouter()
const courses = categories
  .find((c) => c.id === 'courses')
  ?.groups.filter((g) => g.notes.some((n) => !n.locked))
const dialog = ref(),
  input = ref(),
  results = ref()
const query = ref(''),
  scope = ref(''),
  selected = ref(0),
  expanded = ref(new Set())
const blocks = shallowRef(null),
  error = ref(false),
  showHistory = ref(false)
const searching = computed(() => !!query.value.trim())
const scoped = computed(() =>
  recent.filter((n) => !scope.value || (n.section === 'courses' && n.groupId === scope.value)),
)
const read = computed(() =>
  scoped.value
    .filter((n) => readingHistory.has(n.id))
    .sort((a, b) => readingHistory.get(b.id) - readingHistory.get(a.id)),
)
const groups = computed(() => {
  if (searching.value)
    return groupMatches(matches(recent, blocks.value || [], query.value, scope.value))
  const list = showHistory.value
    ? read.value.slice(0, 10)
    : scope.value
      ? scoped.value
      : recent.slice(0, 5)
  return list.map((note) => [{ note }])
})
// Keep arrow-key navigation in the same order as the visible, expanded hits.
const rows = computed(() =>
  groups.value.flatMap(([first, ...more]) => [
    { ...first, count: more.length },
    ...(expanded.value.has(first.note.id) ? more.map((hit) => ({ ...hit, child: true })) : []),
  ]),
)
watch([query, scope, showHistory], () => {
  selected.value = 0
  expanded.value.clear()
  if (results.value) results.value.scrollTop = 0
})
async function open() {
  query.value = scope.value = ''
  selected.value = 0
  showHistory.value = read.value.length > 0
  dialog.value.showModal()
  input.value.focus()
  if (blocks.value) return
  error.value = false
  try {
    blocks.value = (await import('./generated/search.json')).default
  } catch {
    error.value = true
  }
}
function close() {
  dialog.value?.close()
}
defineExpose({ open, close })
function toggle(id, i) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
  selected.value = i
}
function move(delta) {
  selected.value = (selected.value + delta + rows.value.length) % (rows.value.length || 1)
  nextTick(() => dialog.value.querySelector('.focused')?.scrollIntoView({ block: 'nearest' }))
}
async function openResult(row) {
  if (!row) return
  close()
  await router.go(withBase(row.note.url) + (row.anchor ? '#' + row.anchor : ''))
  if (!row.anchor) return
  await nextTick()
  const target = document.getElementById(row.anchor)
  if (target)
    requestAnimationFrame(() => {
      if (!target.isConnected) return
      target.scrollIntoView({ block: 'center' })
      window.dispatchEvent(new CustomEvent('wonderland-hit', { detail: target }))
      target.classList.remove('hit')
      void target.offsetWidth
      target.classList.add('hit')
    })
}
</script>
<template>
  <dialog ref="dialog" @click.self="close" class="search-dialog" aria-label="搜索笔记">
    <div class="query">
      <Search /><input
        ref="input"
        type="search"
        aria-label="搜索公开笔记"
        v-model="query"
        placeholder="搜索标题、章节或正文…"
        @keydown.esc.prevent="close"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="!$event.isComposing && openResult(rows[selected])"
      /><button class="icon" aria-label="关闭" @click="close"><X /></button>
    </div>
    <div class="search-filters">
      <div v-if="!searching" class="recents">
        <button :aria-pressed="!showHistory" @click="showHistory = false">最近更新</button>
        <button :aria-pressed="showHistory" @click="showHistory = true">最近阅读</button>
      </div>
      <span v-else aria-live="polite">{{ groups.length }} 篇匹配</span>
      <label v-if="courses?.length">
        <select v-model="scope" aria-label="限定课程范围">
          <option value="">全站</option>
          <option v-for="g in courses" :key="g.id" :value="g.id">{{ g.name }}</option></select
        ><ChevronDown />
      </label>
    </div>
    <div class="results" ref="results">
      <p v-if="searching && error" class="empty">搜索索引加载失败，请关闭后重试。</p>
      <p v-else-if="searching && !blocks" class="empty">正在加载…</p>
      <p v-else-if="!rows.length" class="empty">
        {{ !searching && showHistory ? '这台设备上还没有阅读记录。' : '没有找到匹配的公开笔记。' }}
      </p>
      <div
        v-for="(r, i) in rows"
        :key="r.note.id + ':' + (r.anchor || '')"
        :class="{ subhit: r.child }"
      >
        <button
          :class="['result', { focused: i === selected }]"
          @click="openResult(r)"
          @mousemove="selected = i"
        >
          <Hash v-if="r.anchor && r.anchor !== 'title'" /><FileText v-else />
          <span
            ><small v-if="!r.child">{{ r.note.group }}</small>
            <strong v-if="!r.child">{{ r.note.title }}</strong>
            <small v-if="r.section">{{ r.section }}</small>
            <span v-if="r.term" class="snippet"
              >{{ r.before }}<mark>{{ r.term }}</mark
              >{{ r.after }}</span
            ></span
          >
          <CornerDownLeft />
        </button>
        <button
          v-if="r.count"
          class="more-hits"
          :aria-expanded="expanded.has(r.note.id)"
          @click="toggle(r.note.id, i)"
        >
          {{ expanded.has(r.note.id) ? '收起' : '展开' }}另外 {{ r.count }} 处匹配 <ChevronDown />
        </button>
      </div>
    </div>
    <div class="hints">
      {{ showHistory && !searching ? '仅保存在此浏览器' : '↑ ↓ 选择　 ↵ 打开　 Esc 关闭' }}
    </div>
  </dialog>
</template>
