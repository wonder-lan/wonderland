<script setup>
import { ref, watch, computed, onMounted } from 'vue'
import {
  Github,
  CircleUserRound,
  X,
  LogOut,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  RefreshCw,
} from 'lucide-vue-next'
import { account, initialize, api, login, logout } from './social.js'
defineProps({ iconOnly: Boolean })
const editor = __WONDERLAND_EDITOR__
const dialog = ref(),
  stats = ref(false),
  unit = ref('day'),
  end = ref(''),
  today = ref(''),
  points = ref([]),
  index = ref(0),
  loading = ref(false),
  error = ref('')
const current = computed(() => points.value[index.value])
const max = computed(() => Math.max(1, ...points.value.map((p) => p.views)))
const sum = (key) => points.value.reduce((n, p) => n + p[key], 0)
const labels = { day: '日', month: '月', year: '年' }
let version = 0
onMounted(initialize)
watch(
  () => account.open,
  (open) => {
    if (open) dialog.value.showModal()
    else {
      dialog.value.close()
      reset()
    }
  },
)
watch(
  () => account.user,
  () => reset(),
)
function reset() {
  version++
  stats.value = false
  points.value = []
  loading.value = false
}
async function load(next = unit.value, date = end.value) {
  if (!account.user?.owner) return
  const request = ++version
  stats.value = true
  unit.value = next
  error.value = ''
  loading.value = true
  points.value = []
  try {
    const data = await api('admin/stats?unit=' + next + (date ? '&end=' + date : ''))
    if (request !== version) return
    points.value = data.points
    today.value = data.today
    end.value = data.end
    index.value = data.points.length - 1
  } catch (e) {
    if (request === version) error.value = e.message
  } finally {
    if (request === version) loading.value = false
  }
}
function move(sign) {
  const d = new Date(end.value)
  if (unit.value === 'day') d.setUTCDate(d.getUTCDate() + sign * 14)
  else if (unit.value === 'month') d.setUTCMonth(d.getUTCMonth() + sign * 12 + 1, 0)
  else d.setUTCFullYear(d.getUTCFullYear() + sign * 5, 11, 31)
  const value = d.toISOString().slice(0, 10)
  load(unit.value, value > today.value ? today.value : value < '2000-01-01' ? '2000-01-01' : value)
}
</script>
<template>
  <button
    class="identity"
    :class="{ signed: account.user }"
    :aria-label="account.user ? '账户 ' + account.user.login : 'GitHub 登录'"
    @click="account.open = true"
  >
    <CircleUserRound v-if="iconOnly && account.user" />
    <template v-else-if="account.user">{{ account.user.login[0].toUpperCase() }}</template>
    <template v-else><Github /><span v-if="!iconOnly">登录</span></template>
  </button>
  <dialog
    ref="dialog"
    class="account"
    :class="{ dashboard: stats }"
    @click.self="account.open = false"
    @close="account.open = false"
    aria-labelledby="account-title"
  >
    <div class="account-body">
      <div class="dialog-title">
        <h2 id="account-title">
          {{ stats ? '全站访问统计' : account.user ? '我的账户' : '登录 wonderland' }}
        </h2>
        <button class="icon" aria-label="关闭账户" @click="account.open = false"><X /></button>
      </div>
      <template v-if="stats && account.user?.owner">
        <div class="stat-controls">
          <small><LockKeyhole /> 仅站主可见</small>
          <div class="stat-switch">
            <button
              v-for="(label, key) in labels"
              :key="key"
              :aria-pressed="unit === key"
              @click="load(key)"
            >
              按{{ label }}
            </button>
          </div>
        </div>
        <div class="stat-range">
          <button
            class="icon"
            aria-label="上一时段"
            :disabled="loading || !end || end <= '2000-01-01'"
            @click="move(-1)"
          >
            <ChevronLeft />
          </button>
          <label
            >截至
            <input
              type="date"
              min="2000-01-01"
              :max="today"
              :value="end"
              @change="load(unit, $event.target.value)"
          /></label>
          <button
            class="icon"
            aria-label="下一时段"
            :disabled="loading || end >= today"
            @click="move(1)"
          >
            <ChevronRight />
          </button>
          <button class="icon" aria-label="刷新统计" @click="load()"><RefreshCw /></button>
        </div>
        <p v-if="loading">正在读取访问记录…</p>
        <p v-else-if="error" role="alert">
          {{ error }} <button class="textlink" @click="load()">重试</button>
        </p>
        <template v-else-if="current">
          <div class="stat-totals">
            <div>
              全站访问量<strong>{{ sum('views').toLocaleString() }}</strong>
            </div>
            <div>
              其中，文章阅读量<strong>{{ sum('reads').toLocaleString() }}</strong>
            </div>
          </div>
          <div class="stat-detail" aria-live="polite">
            {{ current.label }}　{{ current.views }} 次访问 · {{ current.reads }} 次阅读
          </div>
          <div class="bars">
            <button
              v-for="(p, i) in points"
              :key="p.label"
              :aria-label="p.label + '，访问 ' + p.views + '，阅读 ' + p.reads"
              :aria-pressed="index === i"
              @focus="index = i"
              @mouseenter="index = i"
              @click="index = i"
            >
              <i :style="{ height: Math.max(2, (p.views / max) * 108) + 'px' }"></i>
              <small>{{ unit === 'year' ? p.label : p.label.slice(-2) }}</small>
            </button>
          </div>
          <small
            >{{ points[0].label }} 至 {{ end }} · 北京时间<br />全站含首页、分区和文章。排除已登录站主及隐藏文章。</small
          >
        </template>
      </template>
      <template v-else>
        <p v-if="account.error" role="alert">{{ account.error }}</p>
        <template v-if="account.user">
          <p><Github /> {{ account.user.login }} · {{ account.user.owner ? '站主' : '读者' }}</p>
          <button v-if="account.user.owner" class="primary" @click="load()">
            <ChartNoAxesCombined />全站访问统计
          </button>
          <button class="signout" @click="logout"><LogOut />退出登录</button>
        </template>
        <template v-else>
          <p>用同一账号在不同设备上点赞、划线和回复。公开评论会显示你的 GitHub 用户名。</p>
          <button v-if="account.ready" class="primary" @click="login">
            <Github />使用 GitHub 登录
          </button>
          <button v-else-if="!account.online" class="textlink" @click="initialize">重新连接</button>
          <p v-else>
            站点尚未配置 GitHub 登录。<a
              v-if="editor"
              class="textlink"
              :href="editor + '#github'"
              target="_blank"
              rel="noreferrer"
              >打开本机设置 ↗</a
            >
          </p>
        </template>
      </template>
    </div>
  </dialog>
</template>
