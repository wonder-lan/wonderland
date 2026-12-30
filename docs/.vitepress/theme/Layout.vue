<script setup>
import { useData, useRouter, withBase } from 'vitepress'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Settings2, UserRound, Search, Sun, Moon, Menu } from 'lucide-vue-next'
import { useReadingHistory } from './reading.js'
import { notes, categories } from './catalog.js'
import SearchDialog from './SearchDialog.vue'
import Account from './Account.vue'
import { track } from './social.js'
import Home from './Home.vue'
import Archive from './Archive.vue'
import SectionIndex from './SectionIndex.vue'
import IconTips from './IconTips.vue'
import Reader from './Reader.vue'
import Shared from './Shared.vue'
import planet from './art/b612.svg'
import SectionIcon from './SectionIcon.vue'

const { frontmatter: fm, isDark, page } = useData()
const router = useRouter()
useReadingHistory(notes)
onMounted(() => {
  if (fm.value.archive) location.replace(withBase('/about/#writing'))
})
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
const iconOnly = computed(
  () => !!(fm.value.home || fm.value.about || directory.value || reading.value),
)
const finder = ref()
const drawer = ref(false)
function search() {
  drawer.value = false
  finder.value.open()
}
watch(
  () => page.value.relativePath,
  () => {
    drawer.value = false
    finder.value?.close()
  },
)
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
    class="site-header"
    :data-section="section"
    :class="{ landing: fm.home, browsing: fm.about || directory || reading, reading }"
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
      <nav v-if="!fm.home" aria-label="主导航" :class="{ 'section-tabs': directory }">
        <a
          v-for="c in categories"
          :key="c.id"
          :href="withBase('/' + c.id + '/')"
          :class="{ active: section === c.id }"
          :aria-current="section === c.id ? 'page' : undefined"
        >
          <span v-if="directory" class="tab-title">
            <SectionIcon v-if="section === c.id" :section="c.id" />
            {{ c.name }}
          </span>
          <template v-else>{{ c.name }}</template>
        </a>
      </nav>
      <div class="utility">
        <a
          class="about-link"
          :href="withBase('/about/')"
          :aria-current="fm.about ? 'page' : undefined"
          aria-label="关于我"
          data-tip="关于我"
          ><UserRound aria-hidden="true" /><span lang="en">About me</span></a
        >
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
  <Home v-else-if="fm.home" :night="night" />
  <Archive v-else-if="fm.about || fm.archive" />
  <SectionIndex v-else-if="directory" :key="directory.id" :category="directory" />
  <main v-else class="shell missing">
    <h1>404</h1>
    <p>这篇笔记还没有发布，或者地址已经变了。</p>
    <a :href="withBase('/')">返回首页 →</a>
  </main>
  <IconTips :key="page.relativePath" />
  <SearchDialog ref="finder" />
</template>
