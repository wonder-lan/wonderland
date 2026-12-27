<script setup>
import { computed, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { withBase } from 'vitepress'
import {
  LockKeyhole,
  Link2,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-vue-next'
import { notes } from './catalog.js'
import { decrypt, materialize } from './unlock.js'
import Reader from './Reader.vue'
const props = defineProps({ token: String })
const drawer = defineModel('drawer')
const listed = computed(() => notes.find((n) => n.locked && n.id === props.token))
const content = shallowRef(null),
  envelope = shallowRef(null),
  password = ref(''),
  busy = ref(false),
  visible = ref(false),
  error = ref(''),
  failed = ref(false)
let revision = 0
const controller = new AbortController()
function reset() {
  revision++
  content.value?.dispose()
  content.value = null
  drawer.value = false
  password.value = ''
  visible.value = false
  busy.value = false
  error.value = ''
}
function relock() {
  reset()
  window.scrollTo(0, 0)
}
function show(payload) {
  const data = materialize(payload)
  content.value = {
    ...listed.value,
    ...data,
    id: props.token,
    shared: true,
    locked: envelope.value.mode === 'encrypted',
    unlisted: !listed.value,
  }
}
async function load() {
  const current = ++revision
  try {
    if (!/^[a-f0-9]{40}$/.test(props.token)) throw Error()
    const path = '/bundles/' + props.token + '.json'
    const base = import.meta.env.VITE_BUNDLE_BASE
    const response = await fetch(base ? base + path : withBase(path), {
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok) throw Error()
    const data = await response.json()
    if (current !== revision) return
    if (
      data.v !== 1 ||
      !['encrypted', 'unlisted'].includes(data.mode) ||
      (listed.value && data.mode !== 'encrypted')
    )
      throw Error()
    envelope.value = data
    if (data.mode === 'unlisted') show(data.payload)
  } catch {
    if (current === revision) failed.value = true
  }
}
async function open() {
  if (busy.value || !password.value) return
  if (!globalThis.crypto?.subtle) {
    error.value = '请使用 HTTPS 或本机浏览器访问。'
    return
  }
  const request = ++revision
  busy.value = true
  error.value = ''
  try {
    const data = await decrypt(envelope.value, password.value, props.token)
    if (request === revision) show(data)
  } catch {
    if (request === revision) error.value = '口令不正确或内容已更新，请重新输入。'
  } finally {
    if (request === revision) {
      busy.value = false
      password.value = ''
      visible.value = false
    }
  }
}
function leave() {
  if (envelope.value?.mode === 'encrypted') reset()
}
onMounted(() => {
  load()
  window.addEventListener('pagehide', leave)
})
onBeforeUnmount(() => {
  controller.abort()
  reset()
  window.removeEventListener('pagehide', leave)
})
</script>
<template>
  <Reader v-if="content" :note="content" v-model:drawer="drawer" @relock="relock" />
  <main v-else class="share-page shell">
    <a :href="withBase(listed ? '/' + listed.section + '/' : '/')"
      ><ArrowLeft />返回{{ listed?.category || '首页' }}</a
    >
    <section class="gate">
      <div class="badge"><Link2 v-if="failed" /><LockKeyhole v-else /></div>
      <div v-if="failed">
        <h1>分享链接不可用</h1>
        <p>请检查地址，或向作者索取最新链接。</p>
      </div>
      <p v-else-if="!envelope">正在打开笔记…</p>
      <form v-else @submit.prevent="open">
        <h1>{{ listed?.title || '加密笔记' }}</h1>
        <p>请输入作者分享的阅读口令，解锁正文和配图。</p>
        <label for="reader-key">阅读口令</label>
        <div class="password">
          <input
            id="reader-key"
            v-model="password"
            :type="visible ? 'text' : 'password'"
            autocomplete="off"
            spellcheck="false"
            :disabled="busy"
            placeholder="输入口令"
            required
          />
          <button
            type="button"
            class="icon"
            :aria-label="visible ? '隐藏口令' : '显示口令'"
            @click="visible = !visible"
          >
            <EyeOff v-if="visible" /><Eye v-else />
          </button>
        </div>
        <p v-if="error" class="danger" role="alert">{{ error }}</p>
        <button class="primary" :disabled="!password || busy">
          {{ busy ? '正在解锁…' : '解锁阅读' }}<ArrowRight />
        </button>
        <small><ShieldCheck />口令仅用于本机解密，离开页面后自动上锁</small>
      </form>
    </section>
  </main>
</template>
