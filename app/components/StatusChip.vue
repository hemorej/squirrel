<script setup lang="ts">
import type { Status } from '#shared/utils/status'
// Pill with icon + word, never colour alone.
defineProps<{ status: Pick<Status, 'label' | 'icon' | 'tone'> | { label: string, icon: string, tone: string } }>()
const tones: Record<string, string> = {
  leaf: 'bg-leaf-tint text-leaf-text',
  pumpkin: 'bg-pumpkin-tint text-pumpkin-text',
  tomato: 'bg-tomato-tint text-tomato-text',
  lake: 'bg-lake-tint text-lake-text',
  neutral: 'bg-oat text-pine',
}
</script>

<template>
  <span class="inline-flex items-center gap-1.5 rounded-full border-2 border-pine bg-oat px-3 py-1 text-sm font-extrabold" :class="tones[status.tone]">
    <UIcon :name="status.icon" class="size-4" aria-hidden="true" />{{ status.label }}
  </span>
</template>
