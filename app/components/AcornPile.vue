<script setup lang="ts">
// One acorn on the ground for each extra entry box.
defineProps<{ count: number }>()
const tilts = ['-rotate-12', 'rotate-6', '-rotate-3', 'rotate-12']
</script>

<template>
  <div class="flex h-8 items-end gap-1" aria-hidden="true">
    <img v-for="n in count" :key="n" src="/acorn.png" alt="" class="size-7" :class="tilts[(n - 1) % tilts.length]">
  </div>
</template>
