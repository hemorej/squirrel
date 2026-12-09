<script setup lang="ts">
// The Squirrel mascot: the logo artwork plus a badge for each app state (see the design's System 3).
withDefaults(defineProps<{
  pose?: 'stashed' | 'sending' | 'concerned' | 'asking' | 'tucked' | 'oops' | 'ears' | 'key' | 'sleepy'
  size?: number
}>(), { pose: 'stashed', size: 120 })
</script>

<template>
  <svg viewBox="0 0 120 120" :width="size" :height="size" aria-hidden="true" class="shrink-0 overflow-visible">
    <image href="/logo.png" x="2" y="10" width="108" height="108" />

    <g v-if="pose === 'stashed'" fill="#F6B844" stroke="#1E3A2B" stroke-width="2" stroke-linejoin="round">
      <path d="M102 6 106 17 117 21 106 25 102 36 98 25 87 21 98 17Z" />
      <path d="M12 10 14.5 17 21 19.5 14.5 22 12 29 9.5 22 3 19.5 9.5 17Z" />
    </g>

    <g v-else>
      <circle cx="99" cy="21" r="18" fill="#fff" stroke="#1E3A2B" stroke-width="2.5" />
      <text v-if="pose === 'asking'" x="99" y="29" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="24" fill="#1E3A2B">?</text>
      <text v-else-if="pose === 'concerned'" x="99" y="29" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="24" fill="#9B2B13">!</text>
      <text v-else-if="pose === 'sleepy'" x="99" y="27" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="18" fill="#44604F">zz</text>
      <g v-else-if="pose === 'sending'" fill="#1E3A2B" class="animate-pulse">
        <circle cx="90" cy="21" r="3" /><circle cx="99" cy="21" r="3" /><circle cx="108" cy="21" r="3" />
      </g>
      <path v-else-if="pose === 'oops'" d="M99 9C99 9 91 19 91 25A8 8 0 0 0 107 25C107 19 99 9 99 9Z" fill="#D5E6F8" stroke="#1E3A2B" stroke-width="2.5" stroke-linejoin="round" />
      <path v-else-if="pose === 'tucked'" d="M95 12 89 18 95 24M89 18H103A7 7 0 0 1 103 32H96" fill="none" stroke="#1E3A2B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <g v-else-if="pose === 'ears'" stroke="#1E3A2B" stroke-width="2.5" stroke-linejoin="round">
        <path d="M91 25C91 15 95 11 99 11S107 15 107 25L110 28H88Z" fill="#F6B844" />
        <circle cx="99" cy="32" r="2" fill="#1E3A2B" />
      </g>
      <g v-else-if="pose === 'key'" fill="none" stroke="#1E3A2B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="94" cy="16" r="6.5" fill="#F6B844" />
        <path d="M99 21 109 31M105 27 109 23" />
      </g>
    </g>
  </svg>
</template>
