<script setup lang="ts">
import { MAX_BOXES, type EntryComposer } from '~/composables/useEntryComposer'

// The entry boxes, one item each, with the + and Add buttons. `enterSends` suits a keyboard; on a phone Enter is a new line.
const props = defineProps<{ c: EntryComposer, placeholder: string, enterSends?: boolean, autofocus?: boolean }>()

const list = ref<HTMLElement>()
async function add() {
  props.c.add()
  await nextTick()
  list.value?.querySelector<HTMLTextAreaElement>('li:last-child textarea')?.focus()
}
function enter(event: KeyboardEvent) {
  if (!props.enterSends || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
  event.preventDefault()
  props.c.send()
}
const rows = computed(() => (props.c.boxes.length > 1 || props.enterSends ? 1 : 2))
</script>

<template>
  <div class="flex items-end gap-2">
    <ul ref="list" class="field max-h-[40dvh] min-w-0 flex-1 divide-y-2 divide-sage-deep overflow-y-auto !py-0 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-lake-500">
      <li v-for="(box, i) in c.boxes" :key="box.key" class="flex items-center gap-1">
        <textarea
          v-model="box.text" :rows="rows" maxlength="500" :disabled="box.busy" :autofocus="autofocus && i === 0"
          :aria-label="c.boxes.length > 1 ? `New entry ${i + 1}` : 'New entry'" :placeholder="i ? 'Another one…' : placeholder"
          class="max-h-28 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[17px] leading-6 placeholder:truncate focus-visible:!outline-none disabled:opacity-60"
          @keydown.enter="enter"
        />
        <button
          v-if="c.boxes.length > 1" type="button" :disabled="box.busy" :aria-label="`Remove entry ${i + 1}`"
          class="grid size-9 shrink-0 place-items-center rounded-lg text-moss" @click="c.remove(box.key)"
        ><UIcon name="i-heroicons-x-mark" class="size-5" /></button>
      </li>
    </ul>
    <div class="relative shrink-0">
      <UButton type="submit" size="xl" :loading="c.busy" :disabled="!c.canSend" class="h-12 w-20 justify-center">{{ c.busy ? '' : 'Add' }}<span v-if="c.busy" class="sr-only">Adding</span></UButton>
      <!-- a small badge riding the Add button's corner -->
      <UButton
        type="button" size="sm" variant="outline" icon="i-heroicons-plus" :disabled="!c.canAdd" class="absolute -right-2 -top-5 size-8 justify-center !p-0"
        :aria-label="c.canAdd ? 'Add another entry' : `${MAX_BOXES} entries at most`" @click="add"
      />
    </div>
  </div>
</template>
