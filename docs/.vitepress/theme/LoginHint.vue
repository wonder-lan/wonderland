<script setup>
import { Github } from 'lucide-vue-next'
defineProps({ action: { type: String, required: true } })
</script>

<template>
  <button class="login-hint" type="button" :aria-label="'使用 GitHub 登录后' + action">
    <Github aria-hidden="true" /><span><u>登录</u>后即可{{ action }}</span>
  </button>
</template>
