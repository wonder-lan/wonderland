<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'
import courseArt from './art/courses.svg'
import researchArt from './art/research.svg'
import essayArt from './art/essays.svg'
import DirectoryToggle from './DirectoryToggle.vue'
import {
  ArrowUpRight,
  ChevronDown,
  List,
  X,
  ArrowLeft,
  ArrowUp,
  BookOpenText,
  FlaskConical,
  MousePointer2,
  Blocks,
  Terminal,
  Database,
  Network,
  Wrench,
  Globe,
  Cpu,
  Braces,
  CodeXml,
  Workflow,
  Layers,
  Smartphone,
  Boxes,
  ListChecks,
  ShieldCheck,
  NotebookPen,
  Feather,
  Files,
  LockKeyhole,
  FileText,
  Clock3,
} from 'lucide-vue-next'

const props = defineProps({ category: { type: Object, required: true } })
const icons = {
  BookOpenText,
  FlaskConical,
  MousePointer2,
  Blocks,
  Terminal,
  Database,
  Network,
  Wrench,
  Globe,
  Cpu,
  Braces,
  CodeXml,
  Workflow,
  Layers,
  Smartphone,
  Boxes,
  ListChecks,
  ShieldCheck,
  NotebookPen,
  Feather,
}
const sections = {
  courses: {
    art: courseArt,
    english: 'Course notes',
    index: '课程目录',
    unit: '门课程',
    article: '笔记',
  },
  research: {
    art: researchArt,
    english: 'Topics',
    index: '专题目录',
    unit: '个分类',
    article: '文章',
  },
  essays: { art: essayArt, english: 'Essays', index: '随笔目录', unit: '个分类', article: '随笔' },
}
const labels = computed(
  () =>
    sections[props.category.id] ?? {
      english: props.category.id,
      index: '目录',
      unit: '个分类',
      article: '文章',
    },
)
const total = computed(() => props.category.groups.reduce((n, g) => n + g.notes.length, 0))
const firstGroup = computed(
  () => props.category.groups.find((g) => g.notes.length)?.id ?? props.category.groups[0]?.id,
)
const current = ref(firstGroup.value)
const list = ref(),
  chooser = ref(),
  showFloating = ref(false)
const currentName = computed(() => props.category.groups.find((g) => g.id === current.value)?.name)
function openChooser() {
  chooser.value.showModal()
  chooser.value.querySelector('[aria-current]')?.focus()
}
const scrolled = ref(false)
const collapsed = ref(false)
let frame
function updateSection() {
  scrolled.value = window.scrollY > 16
  showFloating.value = window.scrollY > 245
  if (window.innerWidth > 820) chooser.value?.close()
  if (!list.value || frame) return
  frame = requestAnimationFrame(() => {
    frame = null
    const groups = Array.from(list.value.children)
    // Use the same offset as deep links, with a little tolerance for pixel rounding.
    if (!groups.length) return
    const start = parseFloat(getComputedStyle(groups[0]).scrollMarginTop) + 12
    // Near the bottom several anchors may share one scroll position.
    const target = groups.find((g) => '#' + g.id === location.hash)
    const atEnd = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2
    if (
      target &&
      target.getBoundingClientRect().top >= start - 16 &&
      target.getBoundingClientRect().top < innerHeight &&
      atEnd
    ) {
      current.value = target.id
      return
    }
    if (atEnd && window.scrollY > 16 && !target) {
      current.value = groups.at(-1).id
      return
    }
    const above = groups.filter((g) => g.getBoundingClientRect().top <= start)
    current.value = above.at(-1)?.id ?? firstGroup.value
  })
}
onMounted(() => {
  updateSection()
  window.addEventListener('scroll', updateSection)
  window.addEventListener('hashchange', updateSection)
  window.addEventListener('resize', updateSection)
})
onUnmounted(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', updateSection)
  window.removeEventListener('hashchange', updateSection)
  window.removeEventListener('resize', updateSection)
})
</script>

<template>
  <main id="top" class="directory" :class="{ scrolled }">
    <header class="section-title">
      <div class="edition" lang="en">{{ labels.english }}</div>
      <h1><img v-if="labels.art" :src="labels.art" alt="" />{{ category.name }}</h1>
      <p v-if="category.description" class="section-description">{{ category.description }}</p>
      <p v-if="category.groups.length">
        <template v-if="category.groups.length > 1"
          >{{ category.groups.length }} {{ labels.unit }} <span>·</span>
        </template>
        {{ total }} 篇{{ labels.article }}
      </p>
    </header>

    <div v-if="!category.groups.length" class="shelf-empty">
      <Feather aria-hidden="true" />
      <p>还没有公开的{{ labels.article }}。</p>
      <a :href="withBase('/')"><ArrowLeft />返回首页</a>
    </div>
    <div v-else class="shelf" :class="{ single: category.groups.length === 1, collapsed }">
      <template v-if="category.groups.length > 1">
        <button class="choose-group" aria-haspopup="dialog" @click="openChooser">
          <List />{{ currentName }}<ChevronDown />
        </button>
        <button
          v-if="showFloating"
          class="group-trigger floating-index"
          aria-haspopup="dialog"
          :aria-label="labels.index"
          @click="openChooser"
        >
          <List />
        </button>
        <dialog
          ref="chooser"
          class="group-dialog"
          :aria-label="labels.index"
          @click.self="chooser.close()"
        >
          <div class="dialog-title">
            <h2>{{ labels.index }}</h2>
            <button class="icon" aria-label="关闭目录" @click="chooser.close()"><X /></button>
          </div>
          <div class="index-links">
            <a
              v-for="g in category.groups"
              :key="g.id"
              :href="'#' + g.id"
              :aria-current="current === g.id ? 'location' : undefined"
              @click="chooser.close()"
            >
              <component :is="icons[g.icon] || Files" aria-hidden="true" />
              {{ g.name }}<small>{{ g.notes.length }}</small>
            </a>
          </div>
        </dialog>
      </template>
      <aside v-if="category.groups.length > 1" :aria-label="labels.index">
        <div class="directory-heading">
          <h2>{{ labels.index }}</h2>
          <DirectoryToggle v-model="collapsed" controls="section-links" />
        </div>
        <div id="section-links" class="index-links" v-show="!collapsed">
          <a
            v-for="g in category.groups"
            :key="g.id"
            :href="'#' + g.id"
            :aria-current="current === g.id ? 'location' : undefined"
          >
            <component :is="icons[g.icon] || Files" aria-hidden="true" />
            {{ g.name }}
            <small>{{ g.notes.length }}</small>
          </a>
        </div>
      </aside>
      <div ref="list" class="shelf-body">
        <section class="stack" v-for="(g, i) in category.groups" :key="g.id" :id="g.id">
          <span
            v-if="category.id === 'essays' && g.id === 'tech'"
            id="journal"
            class="old-group"
            aria-hidden="true"
          ></span>
          <h2>
            <i aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</i
            >{{ g.name }}
          </h2>
          <p v-if="!g.notes.length" class="stack-empty">暂无{{ labels.article }}</p>
          <a class="note" v-for="n in g.notes" :key="n.id" :href="withBase(n.url)">
            <component :is="n.locked ? LockKeyhole : FileText" aria-hidden="true" />
            <span class="note-title">{{ n.title }}</span>
            <small v-if="n.locked" class="lock-tag">口令阅读</small>
            <template v-else>
              <small class="duration" v-if="n.minutes"
                ><Clock3 aria-hidden="true" />{{ n.minutes }} 分钟</small
              >
              <time :datetime="n.updated">{{ n.updated.replaceAll('-', '.') }}</time>
            </template>
            <ArrowUpRight class="note-arrow" aria-hidden="true" />
          </a>
        </section>
      </div>
    </div>
    <footer>
      <a :href="withBase('/')" class="signature">wonderland</a>
      <a href="#top">回到顶部<ArrowUp aria-hidden="true" /></a>
    </footer>
  </main>
</template>
