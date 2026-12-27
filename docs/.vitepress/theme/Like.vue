<script setup>
import { ref } from 'vue'
import { Heart } from 'lucide-vue-next'
import { account, login } from './social.js'
import LoginHint from './LoginHint.vue'
defineProps({ total: Number, liked: Boolean, busy: Boolean, error: String })
const emit = defineEmits(['toggle', 'refresh'])
const showHint = ref(false)
function vote() {
  if (account.user) emit('toggle')
  else showHint.value = !showHint.value
}
function leave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) showHint.value = false
}
</script>
<template>
  <div class="vote" @keydown.esc="showHint = false" @focusout="leave">
    <button :aria-pressed="liked" :disabled="busy || total == null" @click="vote">
      <Heart :fill="liked ? 'currentColor' : 'none'" />{{ liked ? '已点赞' : '点赞' }}
      <strong>{{ total ?? '–' }}</strong>
    </button>
    <small v-if="error" role="alert"
      >{{ error }} <button @click="$emit('refresh')">重试</button></small
    >
    <small v-else role="status">
      <LoginHint v-if="!account.user && showHint" action="点赞" @click="login" />
    </small>
  </div>
</template>
