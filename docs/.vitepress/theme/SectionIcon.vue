<script setup>
defineProps({ section: { type: String, required: true } })
</script>

<template>
  <svg
    class="section-emblem"
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 78 60"
    fill="none"
    stroke="var(--emblem-edge)"
    stroke-linejoin="round"
    stroke-linecap="round"
  >
    <template v-if="section === 'courses'">
      <g transform="rotate(-8 38 30)">
        <path
          d="M6 19Q16 17 35 27Q48 17 62 19L71 47Q55 46 40 54L34 54Q20 46 4 46Z"
          fill="var(--emblem-shadow)"
        />
        <path
          d="M10 15Q23 15 35 23Q46 14 60 14L67 43Q48 44 37 52Q25 43 7 43Z"
          fill="var(--emblem-glass)"
        />
        <path
          d="M12 9Q28 10 35 22Q46 12 58 10L63 40Q48 40 37 50Q25 40 11 40Z"
          fill="var(--emblem-light)"
        />
        <path
          d="M35 22L37 50M17 19Q25 20 30 25M17 25Q24 26 29 30M17 31Q25 33 29 36M42 25L54 18M42 31L55 25M43 36L55 31"
          stroke-width="1.35"
        />
        <path d="M47 15L49 30L52 26L56 27L54 12Z" fill="var(--emblem-body)" stroke-width="1.4" />
      </g>
      <path
        d="M39 2Q40 9 46 10Q40 11 39 17Q38 11 32 10Q38 9 39 2Z"
        fill="var(--emblem-spark)"
        stroke-width="1.3"
      />
      <path d="M5 10L9 14M22 6L23 10M67 6L64 11M73 17L68 18" />
    </template>
    <template v-else-if="section === 'research'">
      <path d="M40 28L24 55L28 55L41 34L54 55L58 55L43 27Z" fill="var(--emblem-shadow)" />
      <path d="M41 31L41 57M31 45L41 42L51 45" />
      <g transform="rotate(-28 40 24)">
        <path d="M9 20H33V28H9Z" fill="var(--emblem-shadow)" />
        <path d="M20 18H44V30H20Z" fill="var(--emblem-light)" />
        <path d="M33 16L65 12V36L33 32Z" fill="var(--emblem-body)" />
        <path d="M58 13V35M38 16V32M24 18V30M12 20V28" />
        <path d="M64 11C57 11 57 36 64 37C70 37 70 11 64 11Z" fill="var(--emblem-glass)" />
        <path d="M64 17V22" stroke="white" />
      </g>
      <circle cx="41" cy="30" r="4" fill="var(--emblem-light)" />
      <path
        d="M21 5Q22 12 28 13Q22 14 21 20Q20 14 14 13Q20 12 21 5ZM65 29Q66 34 70 35Q66 36 65 41Q64 36 60 35Q64 34 65 29Z"
        fill="var(--emblem-spark)"
        stroke-width="1.5"
      />
      <path d="M35 6V11M32.5 8.5H37.5M8 17L8 20" />
    </template>
    <template v-else-if="section === 'essays'">
      <path d="M9 47Q13 40 13 30L48 28Q50 43 45 51L9 53Z" fill="var(--emblem-shadow)" />
      <path d="M11 48Q16 41 14 25L49 24Q52 39 46 47Z" fill="var(--emblem-light)" />
      <path d="M20 32L31 31M20 37L27 36M19 42L34 41" />
      <path
        d="M34 35C35 26 42 10 68 4Q66 13 61 19L55 21L59 22Q54 29 46 31L43 30L44 32Z"
        fill="var(--emblem-body)"
      />
      <path d="M34 35Q50 17 68 4Q61 21 34 35" fill="var(--emblem-glass)" stroke="none" />
      <path d="M30 40Q45 20 61 10M42 26L44 19M51 18L52 14" />
      <path d="M17 5Q18 12 24 13Q18 14 17 20Q16 14 10 13Q16 12 17 5Z" fill="var(--emblem-spark)" />
      <path d="M29 7V12M26.5 9.5H31.5M61 36V43M57.5 39.5H64.5" />
    </template>
  </svg>
</template>

<style scoped>
.section-emblem {
  --emblem-edge: color-mix(in srgb, var(--brand) 68%, var(--ink));
  --emblem-shadow: color-mix(in srgb, var(--accent) 61%, var(--paper));
  --emblem-body: color-mix(in srgb, var(--accent) 43%, var(--paper));
  --emblem-light: color-mix(in srgb, var(--leaf) 12%, var(--paper));
  --emblem-glass: color-mix(in srgb, var(--leaf) 34%, var(--paper));
  --emblem-spark: color-mix(in srgb, var(--leaf) 60%, var(--paper));
  stroke-width: 1.95;
}
</style>
