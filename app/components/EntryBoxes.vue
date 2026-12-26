<script setup lang="ts">
import { MAX_BOXES, type EntryComposer } from '~/composables/useEntryComposer'

// The entry boxes, one item each in a single field, with + inside it and Add beside it.
// `enterSends` is the desktop layout: it has a keyboard, so Enter sends. On a phone Enter is a new line.
const props = defineProps<{ c: EntryComposer, placeholder: string, enterSends?: boolean, autofocus?: boolean }>()

const list = ref<HTMLElement>()
async function add() {
  props.c.add()
  await nextTick()
  list.value?.querySelector<HTMLTextAreaElement>('li:last-child textarea')?.focus()
}
// Add stays clickable with nothing to send: it puts the cursor in a box instead.
function addClicked(event: MouseEvent) {
  if (props.c.canSend) return
  event.preventDefault()
  const at = props.c.boxes.findIndex(b => !b.text.trim())
  list.value?.querySelectorAll('textarea')[Math.max(at, 0)]?.focus()
}
function enter(event: KeyboardEvent) {
  if (!props.enterSends || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
  event.preventDefault()
  props.c.send()
}
// on a phone a normal message wraps, so every box shows two lines and the amount stays in sight
const tall = computed(() => !props.enterSends)
</script>

<template>
  <div class="flex items-end" :class="enterSends ? 'gap-3' : 'gap-2.5'">
    <div class="relative min-w-0 flex-1 rounded-[14px] border-[2.5px] border-pine bg-white has-[textarea:focus]:outline-3 has-[textarea:focus]:outline-offset-2 has-[textarea:focus]:outline-lake-500">
      <ul ref="list" class="max-h-[40dvh] divide-y-2 divide-sage-deep overflow-y-auto rounded-[inherit]">
        <!-- the right padding keeps text and × clear of + -->
        <li v-for="(box, i) in c.boxes" :key="box.key" class="flex items-center gap-1" :class="enterSends ? 'pl-4 pr-[50px]' : 'pl-3.5 pr-[46px]'">
          <textarea
            v-model="box.text" :rows="tall ? 2 : 1" maxlength="500" :disabled="box.busy" :autofocus="autofocus && i === 0"
            :aria-label="c.boxes.length > 1 ? `New entry ${i + 1}` : 'New entry'" :placeholder="i ? 'Another one…' : placeholder"
            class="block min-w-0 flex-1 resize-none bg-transparent text-[17px] leading-6 placeholder:text-[#66756a] focus-visible:!outline-none disabled:opacity-60"
            :class="tall ? 'h-[79px] py-3' : 'h-[47px] py-[11px] placeholder:truncate'"
            @keydown.enter="enter"
          />
          <button
            v-if="c.boxes.length > 1" type="button" :disabled="box.busy" :aria-label="`Remove entry ${i + 1}`"
            class="grid size-9 shrink-0 place-items-center rounded-lg text-moss" @click="c.remove(box.key)"
          ><UIcon name="i-heroicons-x-mark" class="size-5" /></button>
        </li>
      </ul>
      <button
        type="button" :disabled="!c.canAdd"
        class="absolute bottom-0.5 right-0.5 grid size-11 place-items-center rounded-[10px] text-[#566759] !outline-offset-2 enabled:hover:bg-sage enabled:hover:text-pine disabled:opacity-40"
        :aria-label="c.canAdd ? 'Add another entry' : `${MAX_BOXES} entries at most`"
        :title="c.canAdd ? 'Add another entry' : `${MAX_BOXES} entries at most`" @click="add"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M10 4v12M4 10h12" /></svg>
      </button>
    </div>
    <!-- 4px shorter than a one-box field: the shadow makes up the difference -->
    <button
      type="submit" :disabled="c.busy"
      class="mb-1 grid shrink-0 place-items-center rounded-[14px] border-[2.5px] border-pine bg-honey-500 text-lg font-extrabold text-pine shadow-[0_4px_0_var(--color-pine-500)] !outline-offset-2 enabled:hover:bg-honey-400 enabled:active:translate-y-1 enabled:active:shadow-none"
      :class="enterSends ? 'h-12 w-[104px]' : 'h-20 w-[88px]'" @click="addClicked"
    >
      <template v-if="c.busy"><UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" /><span class="sr-only">Adding</span></template>
      <template v-else>Add</template>
    </button>
  </div>
</template>
