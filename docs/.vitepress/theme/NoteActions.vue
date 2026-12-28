<script setup>
import { ref, nextTick, onMounted, onUnmounted } from 'vue'
import { Check, Heart, Link2, Share2, X } from 'lucide-vue-next'
import { account, login } from './social.js'
import LoginHint from './LoginHint.vue'
import { shareData, canShare } from './share.js'

const props = defineProps({
  note: Object,
  total: Number,
  liked: Boolean,
  busy: Boolean,
  error: String,
})
const emit = defineEmits(['toggle', 'refresh'])
const feedback = ref('')
// Reader is keyed by note id, so feedback is scoped to the current article.
const data = shareData(props.note)
const native = ref(false)
const input = ref()
const copyButton = ref()
let timer

onMounted(() => {
  native.value = canShare(navigator, data)
})
onUnmounted(() => clearTimeout(timer))

function reset() {
  clearTimeout(timer)
  feedback.value = ''
}
function vote() {
  const prompt = feedback.value !== 'login'
  reset()
  if (account.user) emit('toggle')
  else if (prompt) feedback.value = 'login'
}
function leave(event) {
  if (feedback.value === 'login' && !event.currentTarget.contains(event.relatedTarget)) reset()
}
async function copy() {
  reset()
  try {
    await navigator.clipboard.writeText(data.url)
    feedback.value = 'copied'
    timer = setTimeout(reset, 2200)
  } catch {
    feedback.value = 'manual'
    await nextTick()
    input.value?.focus()
    input.value?.select()
  }
}
function dismiss() {
  if (feedback.value === 'manual') copyButton.value?.focus()
  reset()
}
async function share() {
  reset()
  try {
    await navigator.share(data)
  } catch (error) {
    if (error?.name !== 'AbortError') feedback.value = 'unavailable'
  }
}
</script>

<template>
  <div class="vote" @keydown.esc="dismiss" @focusout="leave">
    <div class="note-actions">
      <button :aria-pressed="liked" :disabled="busy || total == null" @click="vote">
        <Heart aria-hidden="true" :fill="liked ? 'currentColor' : 'none'" />{{
          liked ? '已点赞' : '点赞'
        }}
        <strong>{{ total ?? '–' }}</strong>
      </button>
      <div v-if="data" class="share-link" role="group" aria-label="分享笔记">
        <button
          ref="copyButton"
          aria-label="复制链接"
          :class="{ copied: feedback === 'copied' }"
          @click="copy"
        >
          <Check v-if="feedback === 'copied'" aria-hidden="true" />
          <Link2 v-else aria-hidden="true" />
          <span>{{ feedback === 'copied' ? '已复制' : '复制链接' }}</span>
        </button>
        <button v-if="native" aria-label="更多分享" data-tip="更多分享" @click="share">
          <Share2 aria-hidden="true" />
        </button>
      </div>
    </div>
    <small role="status">
      <template v-if="feedback === 'copied'">链接已复制，可粘贴分享</template>
      <template v-else-if="feedback === 'manual'">请手动复制下方链接</template>
      <template v-else-if="feedback === 'unavailable'"
        >无法打开系统分享，请使用「复制链接」</template
      >
      <LoginHint v-else-if="!account.user && feedback === 'login'" action="点赞" @click="login" />
    </small>
    <div v-if="feedback === 'manual'" class="manual-copy">
      <input ref="input" readonly aria-label="笔记链接" :value="data.url" @click="input.select()" />
      <button aria-label="关闭" data-tip="关闭" @click="dismiss"><X aria-hidden="true" /></button>
    </div>
    <small v-if="error" role="alert">
      {{ error }} <button @click="$emit('refresh')">重试</button>
    </small>
  </div>
</template>
