<script setup>
import { withBase } from 'vitepress'
import { Pause, Play } from 'lucide-vue-next'
import { categories } from './catalog.js'
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { createScene } from './flight.js'
import { makeLetters } from './particles.js'
import sparks from './art/sparks.svg'
import wideLake from './art/lake-wide.webp'
import tallLake from './art/lake-tall.webp'
const props = defineProps({ night: Boolean })
const sky = ref(),
  letters = ref(),
  word = ref(),
  decoded = ref(false),
  ready = ref(false)
const stopped = ref(false),
  gathering = ref(false)
let scene, lettering, media, observer, lake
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
// Use the same image as the CSS preload and the gull's texture sampler.
// A rotation during loading may replace the pending image.
async function prepareLake() {
  const src = sky.value.clientWidth > sky.value.clientHeight ? wideLake : tallLake
  if (lake?.getAttribute('src') === src) return
  decoded.value = false
  const image = new Image()
  lake = image
  image.src = src
  try {
    await image.decode()
  } catch {
    // Keep the inline lake and all navigation usable if the full image failed.
    if (!image.naturalWidth) return
  }
  if (lake === image) decoded.value = true
}
function startScene() {
  if (!decoded.value || !sky.value || scene) return
  observer.disconnect()
  if (!sky.value.getContext('2d') || !letters.value.getContext('2d')) return
  scene = createScene(sky.value, lake)
  ready.value = true
  lettering = makeLetters(letters.value, word.value, (v) => (gathering.value = v))
  sync()
  if (!stopped.value) replay()
}
onMounted(() => {
  media = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduce()
  media.addEventListener('change', reduce)
  document.addEventListener('visibilitychange', sync)
  observer = new ResizeObserver(prepareLake)
  observer.observe(sky.value)
})
watch([stopped, () => props.night], sync)
onUnmounted(() => {
  observer.disconnect()
  lake = null
  media.removeEventListener('change', reduce)
  document.removeEventListener('visibilitychange', sync)
  scene?.destroy()
  lettering?.destroy()
})
</script>
<template>
  <main id="top" class="shell front">
    <section class="hero" :class="{ still: stopped || !ready, animated: ready }">
      <div class="lake-print" role="img" aria-label="白鸥飞过青灰色山丘，湖岸从草地间蜿蜒而过">
        <Transition name="lake" @after-leave="startScene">
          <div v-if="!decoded" class="lake-preview" aria-hidden="true"></div>
        </Transition>
      </div>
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
            {{ c.name }}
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
