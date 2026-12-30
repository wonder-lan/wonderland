<script setup>
import { Content, withBase } from 'vitepress'
import { watch, computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import {
  Maximize2,
  Minimize2,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  BookOpen,
  ChevronDown,
  Eye,
  Reply,
  CalendarDays,
  Clock3,
  FileDown,
  Globe,
  LockKeyhole,
  Link2,
  MessageSquareText,
  Highlighter,
  Trash2,
  List,
  FileText,
  Send,
  X,
  MapPin,
} from 'lucide-vue-next'
import { categories, notes } from './catalog.js'
import { useReaderProgress } from './reading.js'
import { account, api, login, track } from './social.js'
import NoteActions from './NoteActions.vue'
import ImageViewer from './ImageViewer.vue'
import LoginHint from './LoginHint.vue'
import DirectoryToggle from './DirectoryToggle.vue'
import ThreadList from './ThreadList.vue'
import { paint, choose } from './selection.js'
defineEmits(['relock'])
const props = defineProps({ note: Object })
const drawer = defineModel('drawer')
const closeDrawerButton = ref()
let desktop
function closeDrawer() {
  drawer.value = false
}
watch(drawer, async (open) => {
  if (desktop?.matches) return
  await nextTick()
  const target = open
    ? closeDrawerButton.value
    : document.querySelector('[aria-controls="reader-sidebar"]')
  target?.focus({ preventScroll: true })
})
const quiet = ref(false),
  docked = ref(false),
  collapsed = ref(false),
  opened = ref([props.note.groupId]),
  article = ref(),
  headings = ref([]),
  outline = ref(),
  popup = ref(),
  active = ref(''),
  tocOpen = ref(false)
const { progress, hideNav } = useReaderProgress(props.note, article)
const copyTimers = new Map()
async function articleClick(event) {
  const button = event.target.closest('.code-copy')
  if (!button) return previewImage(event)
  const code = button.closest('.code-frame').querySelector('pre code')
  if (!code) return
  try {
    await navigator.clipboard.writeText(code.textContent)
  } catch {
    notify('无法访问剪贴板，请选中代码手动复制。')
    return
  }
  if (!button.isConnected) return
  clearTimeout(copyTimers.get(button))
  button.classList.add('copied')
  button.dataset.tip = button.ariaLabel = '已复制'
  copyTimers.set(
    button,
    setTimeout(() => {
      button.classList.remove('copied')
      button.dataset.tip = button.ariaLabel = '复制代码'
      copyTimers.delete(button)
    }, 1800),
  )
}
function changeWrap({ target }) {
  if (target.matches('.code-wrap input')) {
    target.dataset.tip = target.checked ? '关闭自动换行' : '启用自动换行'
    scroll()
  }
}
const viewer = ref()
function previewImage(event) {
  const target = event.target
  if (!target.matches("img[aria-haspopup='dialog']")) return
  if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return
  event.preventDefault()
  viewer.value.open(target)
}
const category = categories.find((c) => c.id === props.note.section)
const siblings = notes.filter((n) => n.section === props.note.section)
const index = siblings.findIndex((n) => n.id === props.note.id)
const remote = ref([]),
  legacy = ref([])
const threads = computed(() => [...remote.value, ...legacy.value])
const dialog = ref(),
  selected = ref(null),
  wantsReply = ref(false),
  draft = ref(''),
  pending = ref(null),
  floater = ref(null),
  notice = ref(''),
  textarea = ref()
const count = computed(() => threads.value.reduce((sum, t) => sum + t.messages.length, 0))
const key = 'wonderland:annotations:v1:' + props.note.id
let clear, delay
function notify(message) {
  notice.value = message
  clearTimeout(clear)
  clear = setTimeout(() => (notice.value = ''), 3000)
}
function expand(id) {
  opened.value = opened.value.includes(id)
    ? opened.value.filter((n) => n !== id)
    : [...opened.value, id]
}
let landed, position
function focusResult(e) {
  landed = e.detail
  position = landed.getBoundingClientRect().top
  scroll()
}
function scroll() {
  docked.value = quiet.value && window.scrollY > 182
  floater.value = null
  if (landed) {
    const box = landed.getBoundingClientRect()
    if (box.top >= 80 && box.top < innerHeight && Math.abs(box.top - position) < 12) {
      const matched = headings.value
        .filter((h) => document.getElementById(h.id)?.getBoundingClientRect().top <= box.top)
        .at(-1)
      if (matched) {
        active.value = matched.id
        return
      }
    }
    landed = null
  }
  const items = headings.value.filter(
    (h) => document.getElementById(h.id)?.getBoundingClientRect().top <= 140,
  )
  const bottom =
    window.scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 3
  active.value = (bottom ? headings.value.at(-1) : items.at(-1) || headings.value[0])?.id
}
// Follow the current heading within its own list without moving the document.
watch(
  [active, quiet, tocOpen],
  () => {
    const list = tocOpen.value ? popup.value : outline.value
    const link = list?.querySelector('[aria-current]')
    if (!link || list.scrollHeight <= list.clientHeight) return
    const row = link.getBoundingClientRect()
    const box = list.getBoundingClientRect()
    if (row.top < box.top) list.scrollTop += row.top - box.top
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom
  },
  { flush: 'post' },
)
// A wider text column changes line wrapping. Keep the paragraph at the top
// of the reading area in place when the desktop sidebar changes width.
watch([collapsed, quiet], async () => {
  if (!article.value || !desktop?.matches) return
  docked.value = quiet.value && window.scrollY > 182
  if (!window.scrollY) return
  const block = Array.from(article.value.querySelectorAll('[id]')).find(
    (el) => el.getBoundingClientRect().bottom > 100,
  )
  if (!block) return
  const top = block.getBoundingClientRect().top
  await nextTick()
  if (block.isConnected) {
    window.scrollBy(0, block.getBoundingClientRect().top - top)
    scroll()
  }
})
function show(t = null) {
  actionError.value = ''
  wantsReply.value = false
  selected.value = t
  floater.value = null
  pending.value = null
  draft.value = ''
  if (!dialog.value.open) dialog.value.showModal()
  if (t) nextTick(() => textarea.value?.focus({ preventScroll: true }))
}
function selection() {
  clearTimeout(delay)
  delay = setTimeout(() => {
    if (dialog.value?.open) return
    floater.value = null
    const item = choose(article.value)
    if (item?.error) {
      notify(item.error)
      return
    }
    if (item) floater.value = item
  }, 70)
}
// Keep just the public anchor while the same tab goes through GitHub.
const resumeKey = 'wonderland:selection:' + props.note.id
function discuss() {
  if (account.ready) {
    const { id, block, start, quote, messages } = selected.value
    try {
      sessionStorage.setItem(
        resumeKey,
        JSON.stringify({
          id,
          block,
          start,
          quote,
          reply: messages.length > 0,
          expires: Date.now() + 600000,
        }),
      )
    } catch {}
  }
  login()
}
function resumeDiscussion() {
  if (props.note.shared || !account.user || dialog.value?.open) return
  try {
    const saved = JSON.parse(sessionStorage.getItem(resumeKey) || 'null')
    if (!saved) return
    sessionStorage.removeItem(resumeKey)
    if (saved.expires < Date.now()) return
    const original = document.getElementById(saved.block)
    const current = remote.value.find((t) => t.id === saved.id)
    if (current) show(current)
    else if (
      !saved.reply &&
      original &&
      article.value?.contains(original) &&
      original.textContent.slice(saved.start, saved.start + saved.quote.length) === saved.quote
    )
      show({ ...saved, messages: [] })
    else notify('原文或讨论已更改，请重新选择。')
  } catch {}
}
function repaint() {
  paint(article.value, threads.value, show)
}
const state = ref({ total: null, liked: false, views: null }),
  busy = ref(false),
  syncError = ref(''),
  actionError = ref('')
const path = 'articles/' + props.note.id
let revision = 0,
  poll,
  stop
track(
  () => (props.note.unlisted ? null : props.note.id),
  () => refresh(),
)
function update() {
  if (selected.value?.messages.length) {
    const fresh = threads.value.find((t) => t.id === selected.value.id)
    if (fresh) {
      selected.value = fresh
      if (!fresh.messages.some((m) => m.id === pending.value && m.canDelete)) pending.value = null
    } else {
      selected.value = null
      dialog.value?.close()
      notify('评论与划线已删除')
    }
  }
  if (article.value && !props.note.shared) repaint()
}
async function refresh() {
  if (!account.loaded || props.note.unlisted) return
  const request = ++revision
  try {
    const data = await api(path)
    if (request !== revision) return
    state.value = { total: data.total, liked: data.liked, views: data.views }
    syncError.value = ''
    if (JSON.stringify(remote.value) !== JSON.stringify(data.threads)) {
      remote.value = data.threads
      update()
    }
    resumeDiscussion()
  } catch (e) {
    if (request === revision) syncError.value = e.message
  }
}
function resume() {
  if (!document.hidden && !busy.value) refresh()
}
async function mutate(suffix, method, body) {
  if (busy.value) return
  actionError.value = ''
  busy.value = true
  revision++
  try {
    const result = await api(path + suffix, method, body)
    await refresh()
    return result
  } catch (e) {
    actionError.value = e.message
    if (!dialog.value?.open) notify(e.message)
    await refresh()
  } finally {
    busy.value = false
  }
}
function toggle() {
  mutate('/like', 'PUT', { liked: !state.value.liked })
}
async function post() {
  const text = draft.value.trim(),
    item = selected.value
  if (!text || !item || item.legacy) return
  const { id, block, start, quote } = item
  const result = await mutate(
    '/comments',
    'POST',
    item.messages.length ? { thread: id, text } : { block, start, quote, text },
  )
  if (!result || selected.value?.id !== id) return
  draft.value = ''
  pending.value = null
  const saved = remote.value.find((t) => t.id === result.thread)
  if (saved) selected.value = saved
  else {
    dialog.value?.close()
    notify('评论已发送，请稍后刷新')
  }
}
async function remove(id) {
  const t = selected.value
  if (t.legacy) {
    const remaining = legacy.value
      .map((row) =>
        row.id === t.id ? { ...row, messages: t.messages.filter((m) => m.id !== id) } : row,
      )
      .filter((row) => row.messages.length)
    try {
      localStorage.setItem(key, JSON.stringify(remaining))
      legacy.value = remaining
      update()
    } catch {
      actionError.value = '无法更改本机批注'
      return
    }
  } else if (!(await mutate('/comments/' + id, 'DELETE'))) return
  pending.value = null
  if (selected.value) actionError.value = '已删除这条评论'
}
function locate(thread) {
  const mark = article.value.querySelector('mark[data-thread="' + CSS.escape(thread.id) + '"]')
  if (!mark) {
    const message = '原文已更改，暂时无法定位。'
    if (dialog.value.open) actionError.value = message
    else notify(message)
    return
  }
  if (dialog.value.open) dialog.value.close()
  mark.scrollIntoView({ block: 'center' })
  mark.focus({ preventScroll: true })
}
function outside(e) {
  if (!e.target.closest('.floating')) floater.value = null
  if (!e.target.closest('.toc-trigger, .outline.popup')) tocOpen.value = false
}
function escape(e) {
  if (e.key === 'Escape') {
    if (
      quiet.value &&
      !e.defaultPrevented &&
      !drawer.value &&
      !tocOpen.value &&
      !floater.value &&
      !document.querySelector('dialog[open]')
    )
      quiet.value = false
    drawer.value = false
    tocOpen.value = false
    floater.value = null
  }
}
async function restoreTarget() {
  const hash = location.hash
  if (!/^#[ph]-[a-f0-9]{12}(-[0-9]+)?$/.test(hash)) return
  const target = document.getElementById(hash.slice(1))
  if (!target) return
  target.classList.add('hit')
  const images = Array.from(article.value.querySelectorAll('img')).filter(
    (image) => !image.complete && image.loading !== 'lazy',
  )
  await Promise.all([
    document.fonts.ready,
    ...images.map((image) => image.decode().catch(() => {})),
  ])
  requestAnimationFrame(() => {
    if (!target.isConnected || hash !== location.hash) return
    target.scrollIntoView({ block: 'center' })
    focusResult({ detail: target })
  })
}
function reload() {
  try {
    legacy.value = JSON.parse(localStorage.getItem(key) || '[]').map((t) => ({
      ...t,
      legacy: true,
      messages: t.messages.map((m) => ({ ...m, author: '本机批注', canDelete: true })),
    }))
  } catch {
    legacy.value = []
  }
  update()
}
function storage(e) {
  if (e.key === key) reload()
}
onMounted(() => {
  desktop = window.matchMedia('(min-width: 871px)')
  desktop.addEventListener('change', closeDrawer)
  headings.value = Array.from(article.value.querySelectorAll('h2')).map((h) => ({
    id: h.id,
    label: h.textContent.trim(),
  }))
  for (const image of article.value.querySelectorAll('img')) {
    if (image.closest('a, button')) continue
    image.tabIndex = 0
    image.setAttribute('role', 'button')
    image.setAttribute('aria-haspopup', 'dialog')
    image.setAttribute('aria-label', image.alt ? '查看原图，' + image.alt : '查看原图')
  }
  restoreTarget()
  scroll()
  window.addEventListener('scroll', scroll)
  document.addEventListener('keydown', escape)
  document.addEventListener('pointerdown', outside)
  if (props.note.unlisted) return
  stop = watch(
    [() => account.loaded, () => account.user],
    ([loaded, user], old) => {
      if (old?.[1] !== user) {
        remote.value = []
        state.value.liked = false
        update()
      }
      if (loaded) refresh()
    },
    { immediate: true },
  )
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
  poll = setInterval(resume, 15000)
  if (props.note.shared) return
  reload()
  document.addEventListener('selectionchange', selection)
  window.addEventListener('storage', storage)
  window.addEventListener('wonderland-hit', focusResult)
})
onUnmounted(() => {
  revision++
  desktop.removeEventListener('change', closeDrawer)
  stop?.()
  clearInterval(poll)
  for (const timer of copyTimers.values()) clearTimeout(timer)
  window.removeEventListener('focus', resume)
  document.removeEventListener('visibilitychange', resume)
  clearTimeout(clear)
  clearTimeout(delay)
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('selectionchange', selection)
  document.removeEventListener('keydown', escape)
  window.removeEventListener('scroll', scroll)
  window.removeEventListener('storage', storage)
  window.removeEventListener('wonderland-hit', focusResult)
})
</script>
<template>
  <div
    class="reader"
    :class="{
      quiet,
      collapsed: collapsed || !category,
      'hide-nav': hideNav && !drawer && !tocOpen,
    }"
  >
    <!-- Mount with the article so the header owns the divider, even when it moves. -->
    <Teleport v-if="article" to=".site-header.reading">
      <div
        class="reading-progress"
        role="progressbar"
        aria-label="阅读进度"
        :aria-valuenow="progress"
        :style="{ transform: 'scaleX(' + progress / 100 + ')' }"
      ></div>
    </Teleport>
    <div class="mask" v-if="drawer" @click="drawer = false"></div>
    <aside
      v-if="category"
      id="reader-sidebar"
      class="tree"
      :class="{ open: drawer }"
      :aria-label="category.name"
    >
      <DirectoryToggle class="desktop" v-model="collapsed" controls="reader-links" />
      <button
        ref="closeDrawerButton"
        class="mobile icon"
        aria-label="收起目录"
        @click="closeDrawer"
      >
        <X />
      </button>
      <div class="tree-links" id="reader-links">
        <h2>
          <a :href="withBase('/' + category.id + '/')">{{ category.name }}</a>
        </h2>
        <div v-for="g in category.groups" :key="g.id">
          <span v-if="!g.notes.length" class="folder empty-folder">
            <BookOpen />{{ g.name }}<small>0</small>
          </span>
          <button
            v-else
            class="folder"
            :aria-expanded="opened.includes(g.id)"
            @click="expand(g.id)"
          >
            <BookOpen />{{ g.name }}<ChevronDown v-if="opened.includes(g.id)" /><ChevronRight
              v-else
            />
          </button>
          <div class="children" v-if="opened.includes(g.id)">
            <a
              v-for="n in g.notes"
              :href="withBase(n.url)"
              :key="n.id"
              :class="{ current: n.id === note.id }"
              @click="drawer = false"
              ><LockKeyhole v-if="n.locked" /><FileText v-else />{{ n.title }}</a
            >
          </div>
        </div>
      </div>
    </aside>
    <div class="reading-sheet" :class="{ 'no-rail': note.shared && !headings.length }">
      <main class="doc">
        <div class="crumb">
          <template v-if="note.unlisted"
            ><a :href="withBase('/')">首页</a><ChevronRight />分享笔记</template
          ><template v-else
            ><a :href="withBase('/' + note.section + '/')">{{ note.category }}</a
            ><ChevronRight /><a :href="withBase('/' + note.section + '/#' + note.groupId)">{{
              note.group
            }}</a></template
          >
          <button
            type="button"
            class="focus-reading"
            :class="{ docked }"
            :aria-pressed="quiet"
            @click="quiet = !quiet"
          >
            <Minimize2 v-if="quiet" aria-hidden="true" /><Maximize2 v-else aria-hidden="true" />
            {{ quiet ? '退出专注' : '专注阅读' }}
          </button>
          <button
            v-if="headings.length"
            class="toc-trigger floating-index"
            aria-label="本页目录"
            :aria-expanded="tocOpen"
            aria-controls="mobile-outline"
            @click="tocOpen = !tocOpen"
          >
            <X v-if="tocOpen" /><List v-else />
          </button>
        </div>
        <div v-if="tocOpen" ref="popup" id="mobile-outline" class="outline popup">
          <h3>本页目录</h3>
          <a
            v-for="h in headings"
            :key="h.id"
            :href="'#' + h.id"
            :aria-current="active === h.id ? 'location' : undefined"
            @click="tocOpen = false"
            >{{ h.label }}</a
          >
        </div>
        <h1 id="title">{{ note.title }}</h1>
        <div class="meta">
          <span><CalendarDays />{{ note.updated }}</span
          ><span><Clock3 />{{ note.minutes }} 分钟阅读</span
          ><span v-if="!note.unlisted" class="views"><Eye />{{ state.views ?? '–' }} 次阅读</span
          ><span v-if="note.locked"><LockKeyhole />已解锁</span
          ><span v-else-if="note.unlisted"><Link2 />仅链接可见</span
          ><span v-else><Globe />公开</span>
          <a
            v-if="note.pdf"
            class="source-pdf"
            :href="withBase(note.pdf)"
            target="_blank"
            rel="noopener noreferrer"
            ><FileDown />查看 PDF</a
          >
          <button v-if="note.locked" @click="$emit('relock')" class="relock">
            <LockKeyhole />重新上锁
          </button>
        </div>
        <article
          ref="article"
          @click="articleClick"
          @keydown="previewImage"
          @toggle.capture="scroll"
          @change="changeWrap"
        >
          <div v-if="note.shared" v-html="note.html"></div>
          <Content v-else />
        </article>
        <ImageViewer ref="viewer" />
        <NoteActions
          v-if="!note.unlisted"
          :note="note"
          :total="state.total"
          :liked="state.liked"
          :busy="busy"
          :error="syncError"
          @toggle="toggle"
          @refresh="refresh"
        />
        <button v-if="!note.shared" class="mobile-feedback" @click="show()">
          <MessageSquareText />划线评论 · {{ count }} <ChevronRight />
        </button>
        <div v-if="!note.unlisted" class="pager">
          <a v-if="index > 0" :href="withBase(siblings[index - 1].url)"
            ><ArrowLeft />{{ siblings[index - 1].title }}</a
          ><a class="next" v-if="siblings[index + 1]" :href="withBase(siblings[index + 1].url)"
            >{{ siblings[index + 1].title }}<ArrowRight
          /></a>
        </div>
      </main>
      <aside v-if="!note.shared || headings.length" class="rail" aria-label="阅读辅助">
        <section v-if="headings.length" class="page-index">
          <h3><List />本页目录</h3>
          <div ref="outline" class="outline">
            <a
              v-for="h in headings"
              :key="h.id"
              :href="'#' + h.id"
              :aria-current="active === h.id ? 'location' : undefined"
              >{{ h.label }}</a
            >
          </div>
        </section>
        <section v-if="!note.shared" class="comments">
          <div class="comment-heading">
            <h3>
              <MessageSquareText />划线评论 <b>{{ count }}</b>
            </h3>
            <button v-if="count" class="textlink" aria-label="全部评论" @click="show()">
              全部 <ArrowRight />
            </button>
          </div>
          <ThreadList
            v-if="threads.length"
            :article="article"
            :threads="threads"
            @open="show"
            @locate="locate"
          />
          <small v-if="syncError" role="status">{{ syncError }}</small>
        </section>
      </aside>
    </div>
  </div>
  <button
    v-if="floater"
    class="floating"
    :style="floater.style"
    @pointerdown.prevent
    @click="show(floater.thread)"
  >
    <Highlighter />划线评论
  </button>
  <dialog v-if="!note.shared" class="discussion" ref="dialog" @click.self="dialog.close()">
    <section>
      <div class="dialog-title">
        <h2>划线评论</h2>
        <button class="icon" aria-label="关闭" @click="dialog.close()"><X /></button>
      </div>
      <template v-if="selected">
        <q>{{ selected.quote }}</q>
        <button class="textlink" v-if="selected.messages.length" @click="locate(selected)">
          <MapPin />定位原文
        </button>
        <div class="message" v-for="m in selected.messages" :key="m.id">
          <div>
            <small>{{ m.author }} · {{ new Date(m.at).toLocaleString('zh-CN') }}</small>
            <template v-if="m.canDelete && pending === m.id"
              ><button class="danger" :disabled="busy" @click="remove(m.id)">确认删除</button
              ><button @click="pending = null">取消</button></template
            >
            <button
              v-else-if="m.canDelete"
              class="icon"
              aria-label="删除评论"
              @click="pending = m.id"
            >
              <Trash2 />
            </button>
          </div>
          <p>{{ m.text }}</p>
        </div>
        <p v-if="actionError || syncError" role="status" class="help">
          {{ actionError || syncError }}
        </p>
        <p v-if="selected.legacy" class="help">旧批注仅保存在本机，未上传。</p>
        <template v-else-if="!account.user">
          <button
            v-if="selected.messages.length && !wantsReply"
            class="textlink reply"
            @click="wantsReply = true"
          >
            <Reply />回复
          </button>
          <LoginHint v-else :action="selected.messages.length ? '回复' : '评论'" @click="discuss" />
        </template>
        <form v-else @submit.prevent="post">
          <textarea
            ref="textarea"
            required
            maxlength="500"
            placeholder="写下你的想法…"
            v-model="draft"
          ></textarea>
          <div class="actions">
            <small>公开 · {{ account.user.login }}</small
            ><button :disabled="busy || !draft.trim()" class="primary">
              <Send />{{ selected.messages.length ? '回复' : '发布评论' }}
            </button>
          </div>
        </form>
      </template>
      <template v-else
        ><p v-if="!count" class="help">{{ syncError || '暂无划线评论。' }}</p>
        <button v-for="t in threads" class="thread" :key="t.id" @click="show(t)">
          <q>{{ t.quote }}</q>
          <p>{{ t.messages.at(-1).text }}</p>
          <small>{{ t.legacy ? '仅本机 · ' : '' }}{{ t.messages.length }} 条评论 →</small>
        </button></template
      >
    </section>
  </dialog>
  <div v-if="notice" class="notice" role="status">{{ notice }}</div>
</template>
