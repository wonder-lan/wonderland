<script setup>
import { onMounted } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps({ controls: { type: String, required: true } })
const collapsed = defineModel({ type: Boolean, required: true })
const key = 'wonderland:sidebar:' + import.meta.env.BASE_URL + ':' + props.controls
onMounted(() => {
  try {
    collapsed.value = sessionStorage.getItem(key) === 'collapsed'
  } catch {}
})
function toggle() {
  const next = !collapsed.value
  collapsed.value = next
  try {
    if (next) sessionStorage.setItem(key, 'collapsed')
    else sessionStorage.removeItem(key)
  } catch {}
}
</script>

<template>
  <button
    class="icon directory-toggle"
    type="button"
    :aria-label="collapsed ? '展开目录' : '收起目录'"
    :aria-expanded="!collapsed"
    :aria-controls="controls"
    @click="toggle"
  >
    <ChevronRight v-if="collapsed" aria-hidden="true" />
    <ChevronLeft v-else aria-hidden="true" />
  </button>
</template>
