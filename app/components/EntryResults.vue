<script setup lang="ts">
import type { EntryComposer } from '~/composables/useEntryComposer'

// Everything that came back: one "Stashing it…" while sending, then what needs attention, then what was recorded.
const props = defineProps<{ c: EntryComposer, links?: boolean, compact?: boolean }>()

const sending = computed(() => props.c.boxes.find(b => b.busy && !b.result))
const waiting = computed(() => props.c.boxes.filter(b => b !== sending.value && (b.error || b.result)))
// with several about, say which text each card is for
const named = computed(() => props.c.boxes.length + props.c.done.length > 1)
</script>

<template>
  <div class="flex flex-col gap-4">
    <EntryResult v-if="sending" :key="sending.key" :c="sending" :compact="compact" />
    <div v-for="item in waiting" :key="item.key" class="flex flex-col gap-1">
      <p v-if="named" class="truncate text-sm text-moss">“{{ item.sentText }}”</p>
      <EntryResult :c="item" :links="links" :compact="compact" />
    </div>
    <EntryResult v-for="item in c.done" :key="item.key" :c="item" :links="links" :compact="compact" />
  </div>
</template>
