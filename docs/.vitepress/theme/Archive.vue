<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import planet from './art/b612.svg'
import {
  Github,
  ArrowUpRight,
  ArrowUp,
  X,
  CalendarDays,
  FileText,
  ChevronDown,
} from 'lucide-vue-next'
import { recent } from './catalog.js'
import { withBase } from 'vitepress'
import { writingStats, calendar } from './writing.js'
const { list, grouped, totals, years, minutes } = writingStats(recent)
const max = Math.max(1, ...totals.values())
const year = ref(years.at(-1)),
  selection = ref(''),
  tip = ref(null),
  scrolled = ref(false)
const days = computed(() => [...grouped.keys()].filter((date) => date.startsWith(year.value + '-')))
const visible = computed(() => (selection.value ? [selection.value] : days.value))
const dayName = ['一', '二', '三', '四', '五', '六', '日']
let phone
const split = ref(false)
const resize = () => {
  split.value = phone.matches
  tip.value = null
}
const scroll = () => {
  scrolled.value = window.scrollY > 16
  tip.value = null
}
onMounted(() => {
  phone = window.matchMedia('(max-width: 720px)')
  resize()
  scroll()
  window.addEventListener('scroll', scroll, { passive: true })
  phone.addEventListener('change', resize)
})
onUnmounted(() => {
  window.removeEventListener('scroll', scroll)
  phone.removeEventListener('change', resize)
})
const build = (start, end) => calendar(year.value, grouped, start, end)
const charts = computed(() => (split.value ? [build(0, 6), build(6, 12)] : [build(0, 12)]))
function format(date) {
  const [, m, d] = date.split('-')
  return +m + ' 月 ' + +d + ' 日'
}
function weekday(date) {
  return '周' + dayName[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]
}
function choose(cell) {
  selection.value = cell.date === selection.value ? '' : cell.date
  tip.value = null
}
function describe(e, cell) {
  const b = e.currentTarget.getBoundingClientRect()
  tip.value = { x: Math.min(innerWidth - 91, Math.max(91, b.left + b.width * 0.5)), y: b.top, cell }
}
function setYear(y) {
  year.value = y
  selection.value = ''
  tip.value = null
}
</script>
<template>
  <main id="top" class="directory archive" :class="{ scrolled }" @keydown.esc="setYear(year)">
    <header class="profile">
      <div class="portrait" aria-hidden="true"><img :src="planet" alt="" /></div>
      <div>
        <div class="edition" lang="en">About me</div>
        <h1>你好，我是 <em>Lan</em></h1>
        <p>
          我在这里整理南京大学软件工程的课程笔记，也写研究和生活中的小事。<br />最近在关注智能体的执行安全，闲时喜欢给自己做些小工具。
        </p>
        <a href="https://github.com/wonder-lan" target="_blank" rel="noopener noreferrer">
          <Github aria-hidden="true" /> GitHub · wonder-lan <ArrowUpRight aria-hidden="true" />
        </a>
      </div>
    </header>
    <div>
      <div class="archive-intro" id="writing">
        <h2>写作足迹</h2>
        <p>
          共 {{ list.length }} 篇公开笔记<span>·</span>{{ grouped.size }} 个更新日<span>·</span>约
          {{ minutes < 60 ? minutes + ' 分钟' : Math.round(minutes / 60) + ' 小时' }}阅读
        </p>
      </div>
      <div v-if="list.length">
        <section class="almanac" aria-label="写作热力图">
          <div class="heat-title">
            <div class="heat-caption">
              <h2>{{ year }}</h2>
              <span>{{ totals.get(year) }} 篇笔记　/　{{ days.length }} 天有更新</span>
            </div>
            <div class="years" aria-label="按年份查看">
              <button
                v-for="y in years"
                :key="y"
                :aria-pressed="y === year"
                @click="setYear(y)"
                :aria-label="y + ' 年，' + totals.get(y) + ' 篇'"
              >
                <span>{{ y }}</span> <b>{{ totals.get(y) }}</b>
                <i :style="{ width: (totals.get(y) / max) * 100 + '%' }"></i>
              </button>
            </div>
          </div>
          <div
            v-for="(chart, index) in charts"
            :key="index"
            class="heat-grid"
            :style="{ '--cols': chart.columns }"
          >
            <span
              v-for="month in chart.months"
              class="month"
              :key="month.month"
              :style="{ gridColumn: month.col + ' / span 3', gridRow: 1 }"
              >{{ month.month }}月</span
            >
            <span
              v-for="idx in [0, 2, 4, 6]"
              :key="dayName[idx]"
              class="week"
              :style="{ gridRow: idx + 2, gridColumn: 1 }"
              >{{ dayName[idx] }}</span
            >
            <button
              v-for="cell in chart.cells"
              :key="cell.date"
              :data-date="cell.date"
              :class="['day', 'l' + cell.level, { chosen: selection === cell.date }]"
              :style="{ gridRow: cell.row, gridColumn: cell.col }"
              :tabindex="cell.count ? 0 : -1"
              :aria-label="cell.date + '，' + cell.count + ' 篇'"
              :aria-disabled="!cell.count"
              :aria-pressed="selection === cell.date"
              @click="cell.count && choose(cell)"
              @focus="describe($event, cell)"
              @blur="tip = null"
              @pointerenter="describe($event, cell)"
              @pointerleave="tip = null"
            ></button>
          </div>
          <div class="heat-foot">
            <span><CalendarDays />按每篇公开笔记的最后更新日期统计</span>
            <span class="scale">少 <i v-for="k in 5" :key="k" :class="'l' + (k - 1)"></i> 多</span>
          </div>
          <div
            v-if="tip"
            class="date-tip"
            :class="{ below: tip.y < 116 }"
            :style="{ left: tip.x + 'px', top: tip.y + 'px' }"
            role="tooltip"
          >
            {{ format(tip.cell.date) }} · {{ weekday(tip.cell.date) }}　{{
              tip.cell.count ? tip.cell.count + ' 篇' : '无更新'
            }}
          </div>
        </section>
        <section class="writing-log" aria-label="更新记录">
          <div class="archive-line">
            <h2 aria-live="polite">
              {{ selection ? format(selection) : year + ' 年更新' }}
              <small>{{ selection ? grouped.get(selection).length : totals.get(year) }} 篇</small>
            </h2>
            <label class="choose-date" v-if="split">
              <select v-model="selection" aria-label="筛选更新日期">
                <option value="">全部日期</option>
                <option v-for="date in days" :key="date" :value="date">
                  {{ date.slice(5).replace('-', '.') }} · {{ grouped.get(date).length }} 篇
                </option></select
              ><ChevronDown
            /></label>
            <button class="clear-day" v-else-if="selection" @click="selection = ''">
              查看全年 <X />
            </button>
            <small v-else>点选有颜色的日期，查看当天笔记</small>
          </div>
          <div class="log-day" v-for="date in visible" :key="date">
            <div class="entry-date">
              <time :datetime="date">{{ date.slice(5).replace('-', '.') }}</time
              ><small>{{ weekday(date) }}</small>
            </div>
            <div class="day-notes">
              <a
                v-for="item in grouped.get(date)"
                :key="item.id"
                class="log-item"
                :href="withBase(item.url)"
                target="_blank"
                rel="noreferrer"
              >
                <FileText /><span>{{ item.title }}</span
                ><small>{{ item.group }}</small
                ><ArrowUpRight />
              </a>
            </div>
          </div>
        </section>
      </div>
      <div v-else class="shelf-empty">暂时还没有公开笔记</div>
    </div>
    <footer>
      <a :href="withBase('/')" class="signature">wonderland</a
      ><a href="#top">回到顶部 <ArrowUp /></a>
    </footer>
  </main>
</template>
