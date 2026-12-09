<script setup lang="ts">
// Oat track, Pine outline, status fill, notches at 50 and 80, pace marker. Overspent = hatched Tomato, full width.
const props = defineProps<{ percent: number | null, overspent?: boolean, tone?: string, pace?: number | null, label: string }>()
const fills: Record<string, string> = { leaf: 'bg-leaf-fill', pumpkin: 'bg-pumpkin-fill', tomato: 'bg-tomato-fill', lake: 'bg-lake-fill' }
const width = computed(() => (props.overspent ? 100 : Math.max(0, Math.min(100, props.percent ?? 0))))
</script>

<template>
  <div
    role="progressbar" :aria-label="label" :aria-valuenow="Math.min(100, props.percent ?? 0)" aria-valuemin="0" aria-valuemax="100"
    class="relative h-5 overflow-visible rounded-full border-2 border-pine bg-oat"
  >
    <div class="absolute inset-y-0 left-0 overflow-hidden rounded-full" :style="{ width: `${width}%` }">
      <div v-if="overspent" class="size-full" style="background: repeating-linear-gradient(135deg, var(--color-tomato-fill) 0 6px, #fff 6px 9px)" />
      <div v-else class="size-full" :class="fills[tone ?? 'lake']" />
    </div>
    <span class="absolute inset-y-0 left-1/2 w-0.5 bg-pine/30" />
    <span class="absolute inset-y-0 left-[80%] w-0.5 bg-pine/30" />
    <span v-if="pace != null" class="absolute -inset-y-1.5 w-1.5 -translate-x-1/2 rounded-sm border-2 border-pine bg-pine" :style="{ left: `${Math.min(100, pace)}%` }" aria-hidden="true" />
  </div>
</template>
