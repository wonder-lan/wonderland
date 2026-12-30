<script setup>
import { withBase } from 'vitepress'
import { ArrowRight, Pause, Play } from 'lucide-vue-next'
import { categories } from './catalog.js'
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { createScene } from './flight.js'
import { makeLetters } from './particles.js'
import sparks from './art/sparks.svg'
const props = defineProps({ night: Boolean })
const sky = ref(),
  letters = ref(),
  word = ref(),
  ready = ref(false)
const stopped = ref(false),
  gathering = ref(false)
let scene, lettering, media
function replay() {
  lettering?.play()
}
function reduce() {
  stopped.value = media.matches
}
function toggle() {
  stopped.value = !stopped.value
}
function sync() {
  const live = !document.hidden && !stopped.value
  scene?.update(props.night, live)
  if (stopped.value) lettering?.finish()
}
onMounted(() => {
  media = window.matchMedia('(prefers-reduced-motion: reduce)')
  stopped.value = media.matches
  if (!sky.value.getContext('2d') || !letters.value.getContext('2d')) return
  scene = createScene(sky.value)
  ready.value = true
  lettering = makeLetters(letters.value, word.value, (v) => (gathering.value = v))
  media.addEventListener('change', reduce)
  document.addEventListener('visibilitychange', sync)
  sync()
  if (!stopped.value) {
    gathering.value = true
    replay()
  }
})
watch([stopped, () => props.night], sync)
onUnmounted(() => {
  media.removeEventListener('change', reduce)
  document.removeEventListener('visibilitychange', sync)
  scene?.destroy()
  lettering?.destroy()
})
</script>
<template>
  <main id="top" class="shell front">
    <section class="hero" :class="{ still: stopped, animated: ready }">
      <div
        class="lake-print"
        role="img"
        aria-label="白鸥飞过青灰色山丘，湖岸从草地间蜿蜒而过"
      ></div>
      <div class="lake-light" aria-hidden="true">
        <div class="sun-wash"></div>
        <div class="ripples">
          <i
            v-for="n in 24"
            :key="n"
            :style="{
              left: ((n * 37) % 87) + '%',
              top: ((n * 29) % 96) + '%',
              width: 2 + ((n * 7) % 13) + '%',
              animationDelay: -(n * 0.71) + 's',
              animationDuration: 3.5 + (n % 5) * 0.85 + 's',
            }"
          ></i>
        </div>
      </div>
      <canvas class="flight" ref="sky" aria-hidden="true"></canvas>
      <div class="intro">
        <div class="planet-label">PLANET B612</div>
        <h1 :class="{ gathering }">
          <button class="replay" aria-label="wonderland，重播粒子聚字" @click="replay">
            <span class="ink-line" ref="word"
              ><span>wonder</span><em>land</em><i class="baseline"></i><img :src="sparks" alt=""
            /></span>
          </button>
          <canvas class="letters" ref="letters" aria-hidden="true"></canvas>
        </h1>
        <div class="actions" role="navigation" aria-label="分区导航">
          <a
            v-for="c in categories"
            :key="c.id"
            :class="{ 'course-link': c.id === 'courses' }"
            :href="withBase('/' + c.id + '/')"
          >
            {{ c.name }}<ArrowRight aria-hidden="true" />
          </a>
        </div>
      </div>
      <button
        v-if="ready"
        class="movement"
        :data-tip="stopped ? '播放动效' : '暂停动效'"
        :aria-label="stopped ? '播放动效' : '暂停动效'"
        @click="toggle"
      >
        <Play v-if="stopped" /><Pause v-else />
      </button>
    </section>
  </main>
</template>
