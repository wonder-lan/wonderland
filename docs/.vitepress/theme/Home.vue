<script setup>
import { withBase } from 'vitepress'
import { ArrowRight } from 'lucide-vue-next'
import { categories } from './catalog.js'
import sparks from './art/sparks.svg'
</script>
<template>
  <main id="top" class="shell front">
    <section class="hero">
      <div
        class="lake-print"
        role="img"
        aria-label="白鸥飞过青灰色山丘，湖岸从草地间蜿蜒而过"
      ></div>
      <div class="intro">
        <div class="planet-label">PLANET B612</div>
        <h1>wonder<em>land</em><img :src="sparks" alt="" /></h1>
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
    </section>
  </main>
</template>
