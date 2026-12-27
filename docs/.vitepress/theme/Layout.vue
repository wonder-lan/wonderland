<script setup>
import { useData, useRouter, withBase } from 'vitepress'
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import {
  Settings2,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  CornerDownLeft,
  Hash,
  FileText,
} from 'lucide-vue-next'
import { notes, categories, recent } from './catalog.js'
import { matches } from './search.js'
import Account from './Account.vue'
import { track } from './social.js'
import Home from './Home.vue'
import SectionIndex from './SectionIndex.vue'
import IconTips from './IconTips.vue'
import Reader from './Reader.vue'
import Shared from './Shared.vue'
import planet from './art/b612.svg'

const { frontmatter: fm, isDark, page } = useData()
const router = useRouter()
track(() =>
  fm.value.home
    ? '@home'
    : fm.value.section && !fm.value.noteId && !fm.value.shared
      ? '@' + fm.value.section
      : null,
)
// Server rendering has no access to the browser's color preference.
const mounted = ref(false)
const night = computed(() => mounted.value && isDark.value)
const token = ref('')
const editor = __WONDERLAND_EDITOR__
function updateToken() {
  const value = new URLSearchParams(location.search).get('n') || ''
  if (token.value !== value) drawer.value = false
  token.value = value
}
onMounted(() => {
  mounted.value = true
  updateToken()
  router.onAfterRouteChange = updateToken
})
onUnmounted(() => {
  router.onAfterRouteChange = undefined
})
const active = computed(() =>
  notes.find((n) => n.id === (fm.value.shared ? token.value : fm.value.noteId)),
)
const section = computed(() => active.value?.section || fm.value.section)
const directory = computed(
  () => !fm.value.noteId && !fm.value.shared && categories.find((c) => c.id === fm.value.section),
)
const reading = computed(() => !!(fm.value.noteId || fm.value.shared))
const iconOnly = computed(() => !!(fm.value.home || directory.value || reading.value))
const header = ref()

// Paint the same slice of the page gradient behind the sticky navigation.
// Only the header changes on scroll. The article can resize as images load.
onMounted(() => {
  watch(
    reading,
    (enabled, _, cleanup) => {
      if (!enabled) return
      const bar = header.value
      const align = () => bar.style.setProperty('--wash-y', -window.scrollY + 'px')
      const resize = new ResizeObserver(([entry]) => {
        bar.style.setProperty('--wash-height', entry.contentRect.height + 'px')
        align()
      })
      resize.observe(document.body)
      align()
      window.addEventListener('scroll', align, { passive: true })
      cleanup(() => {
        resize.disconnect()
        window.removeEventListener('scroll', align)
        bar.style.removeProperty('--wash-height')
        bar.style.removeProperty('--wash-y')
      })
    },
    { immediate: true },
  )
})
const dialog = ref(),
  query = ref(''),
  input = ref(),
  selected = ref(0),
  drawer = ref(false),
  blocks = ref([]),
  error = ref(false)
const rows = computed(() =>
  query.value.trim()
    ? matches(notes, blocks.value, query.value)
    : recent.slice(0, 5).map((note) => ({ note })),
)
async function search() {
  drawer.value = false
  query.value = ''
  dialog.value.showModal()
  input.value.focus()
  if (blocks.value.length) return
  error.value = false
  try {
    blocks.value = (await import('./generated/search.json')).default
  } catch {
    error.value = true
  }
}
watch(query, () => {
  selected.value = 0
})
watch(
  () => page.value.relativePath,
  () => {
    drawer.value = false
    dialog.value?.close()
  },
)
function move(delta) {
  selected.value = (selected.value + delta + rows.value.length) % (rows.value.length || 1)
  nextTick(() => dialog.value.querySelector('.focused')?.scrollIntoView({ block: 'nearest' }))
}
async function openResult(row) {
  if (!row) return
  dialog.value.close()
  await router.go(withBase(row.note.url) + (row.anchor ? '#' + row.anchor : ''))
  await nextTick()
  const target = document.getElementById(row.anchor)
  if (target)
    requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'center' })
      window.dispatchEvent(new CustomEvent('wonderland-hit', { detail: target }))
      target.classList.remove('hit')
      void target.offsetWidth
      target.classList.add('hit')
    })
}
function key(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    search()
  }
  if (e.key === 'Escape') drawer.value = false
}
onMounted(() => window.addEventListener('keydown', key))
onUnmounted(() => window.removeEventListener('keydown', key))
</script>
<template>
  <header
    ref="header"
    class="site-header"
    :class="{ landing: fm.home, browsing: directory || reading, reading }"
  >
    <div :class="fm.home ? 'cover-tools' : 'top'">
      <div v-if="!fm.home" class="site-brand">
        <button
          v-if="active?.section"
          class="mobile icon reader-menu"
          aria-label="打开笔记目录"
          aria-controls="reader-sidebar"
          :aria-expanded="drawer"
          @click="drawer = true"
        >
          <Menu />
        </button>
        <a class="wordmark" data-tip="返回主页" :href="withBase('/')"
          ><img :src="planet" alt="" />wonderland</a
        >
      </div>
      <nav v-if="!fm.home" aria-label="主导航">
        <a
          v-for="c in categories"
          :key="c.id"
          :href="withBase('/' + c.id + '/')"
          :class="{ active: section === c.id }"
          :aria-current="section === c.id ? 'page' : undefined"
          >{{ c.name }}</a
        >
      </nav>
      <div class="utility">
        <button
          class="finder"
          aria-label="搜索笔记"
          aria-keyshortcuts="Control+k Meta+k"
          data-tip="搜索笔记"
          @click="search"
        >
          <Search /><template v-if="!iconOnly"><span>搜索笔记</span><kbd>Ctrl K</kbd></template>
        </button>
        <button
          class="icon"
          aria-label="切换明暗模式"
          :data-tip="night ? '切换到浅色模式' : '切换到深色模式'"
          @click="isDark = !isDark"
        >
          <Sun v-if="night" /><Moon v-else />
        </button>
        <a
          v-if="editor"
          class="icon admin-link"
          :href="editor"
          aria-label="本机发布设置"
          target="_blank"
          rel="noreferrer"
          ><Settings2
        /></a>
        <Account :icon-only="iconOnly" />
      </div>
    </div>
  </header>
  <Shared v-if="fm.shared" :key="token" :token="token" v-model:drawer="drawer" />
  <Reader v-else-if="active" :key="active.id" :note="active" v-model:drawer="drawer" />
  <Home v-else-if="fm.home" />
  <SectionIndex v-else-if="directory" :key="directory.id" :category="directory" />
  <main v-else class="shell missing">
    <h1>404</h1>
    <p>这篇笔记还没有发布，或者地址已经变了。</p>
    <a :href="withBase('/')">返回首页 →</a>
  </main>
  <IconTips :key="page.relativePath" />
  <dialog ref="dialog" @click.self="dialog.close()" class="search-dialog">
    <div class="query">
      <Search /><input
        ref="input"
        type="search"
        aria-label="搜索公开笔记"
        v-model="query"
        placeholder="搜索标题、章节或正文…"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="!$event.isComposing && openResult(rows[selected])"
      /><button class="icon" aria-label="关闭" @click="dialog.close()"><X /></button>
    </div>
    <div class="results">
      <p class="muted">{{ query.trim() ? '匹配结果 · ' + rows.length : '最近更新' }}</p>
      <p v-if="error">搜索索引加载失败，请关闭后重试。</p>
      <p v-else-if="!rows.length" class="empty">
        {{ blocks.length ? '没有找到匹配的公开笔记。' : '正在加载…' }}
      </p>
      <button
        v-for="(r, i) in rows"
        :key="r.note.id + (r.anchor || '')"
        :class="['result', { focused: i === selected }]"
        @click="openResult(r)"
        @mousemove="selected = i"
      >
        <Hash v-if="r.anchor && r.anchor !== 'title'" /><FileText v-else />
        <span
          ><small
            >{{ r.note.group }}<template v-if="r.section"> / {{ r.section }}</template></small
          ><strong>{{ r.note.title }}</strong
          ><span v-if="r.anchor" class="snippet"
            >{{ r.before }}<mark v-if="r.term">{{ r.term }}</mark
            >{{ r.after }}</span
          ></span
        ><CornerDownLeft />
      </button>
    </div>
    <div class="hints">↑ ↓ 选择　 ↵ 打开　 Esc 关闭</div>
  </dialog>
</template>
