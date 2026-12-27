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

const addLabel = computed(() => (props.c.canAdd ? 'Add another entry' : `${MAX_BOXES} entries at most`))
// On a phone a normal message wraps, so each box grows to fit its text and the amount stays in sight.
function fit() {
  if (props.enterSends || !list.value) return
  const { scrollTop } = list.value
  for (const area of list.value.querySelectorAll('textarea')) {
    area.style.height = 'auto'
    area.style.height = `${area.scrollHeight}px`
  }
  // shrinking a box to measure it can move a scrolled list
  list.value.scrollTop = scrollTop
}
// the text can change from code (Undo), and adding or removing a box changes the width left for text
watch(() => props.c.boxes.map(b => `${b.key}:${b.text}`), fit, { flush: 'post' })
onMounted(() => {
  let width = 0
  const observer = new ResizeObserver(([entry]) => {
    if (entry!.contentRect.width === width) return
    width = entry!.contentRect.width
    fit()
  })
  observer.observe(list.value!)
  document.fonts.ready.then(fit)
  onBeforeUnmount(() => observer.disconnect())
})
</script>

<template>
  <div class="flex items-end" :class="enterSends ? 'gap-3' : 'gap-2.5'">
    <div class="relative min-w-0 flex-1 rounded-[14px] border-[2.5px] border-pine bg-white has-[textarea:focus]:outline-3 has-[textarea:focus]:outline-offset-2 has-[textarea:focus]:outline-lake-500">
      <ul ref="list" class="max-h-[40dvh] divide-y-2 divide-sage-deep overflow-y-auto rounded-[inherit]">
        <!-- on desktop the right padding keeps text and × clear of +; on a phone + is part of the last row, so it scrolls with it.
             There, × stays out of the + column in every row: adding a box moves the rows, and a second quick tap on + must not remove one -->
        <li
          v-for="(box, i) in c.boxes" :key="box.key" class="flex"
          :class="enterSends ? 'items-center gap-1 pl-4 pr-[50px]' : 'items-end pl-3.5'"
        >
          <textarea
            v-model="box.text" rows="1" maxlength="500" :disabled="box.busy" :autofocus="autofocus && i === 0"
            :aria-label="c.boxes.length > 1 ? `New entry ${i + 1}` : 'New entry'" :placeholder="i ? 'Another one…' : placeholder"
            class="block min-w-0 flex-1 resize-none bg-transparent text-ellipsis py-[11px] text-[17px] leading-6 placeholder:truncate placeholder:text-[#66756a] focus-visible:!outline-none disabled:opacity-60"
            :class="enterSends ? 'h-[47px]' : 'h-[46px]'"
            @keydown.enter="enter"
          />
          <button
            v-if="c.boxes.length > 1" type="button" :disabled="box.busy" :aria-label="`Remove entry ${i + 1}`"
            class="grid shrink-0 place-items-center rounded-lg text-moss"
            :class="enterSends ? 'size-9' : ['h-[46px] w-9', { 'mr-11': i < c.boxes.length - 1 }]" @click="c.remove(box.key)"
          ><UIcon name="i-heroicons-x-mark" class="size-5" /></button>
          <button
            v-if="!enterSends && i === c.boxes.length - 1" type="button" :disabled="!c.canAdd" :aria-label="addLabel" :title="addLabel"
            class="grid h-[46px] w-11 shrink-0 place-items-center rounded-[10px] text-[#566759] !-outline-offset-3 disabled:opacity-40" @click="add"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M10 4v12M4 10h12" /></svg>
          </button>
        </li>
      </ul>
      <button
        v-if="enterSends" type="button" :disabled="!c.canAdd"
        class="absolute bottom-0.5 right-0.5 grid size-11 place-items-center rounded-[10px] text-[#566759] !outline-offset-2 enabled:hover:bg-sage enabled:hover:text-pine disabled:opacity-40"
        :aria-label="addLabel" :title="addLabel" @click="add"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M10 4v12M4 10h12" /></svg>
      </button>
    </div>
    <!-- shorter than a one-box field: the shadow and bottom margin make up the difference -->
    <button
      type="submit" :disabled="c.busy"
      class="grid h-12 shrink-0 place-items-center border-[2.5px] border-pine bg-honey-500 font-extrabold text-pine !outline-offset-2 enabled:hover:bg-honey-400 enabled:active:shadow-none"
      :class="enterSends
        ? 'mb-1 w-[104px] rounded-[14px] text-lg shadow-[0_4px_0_var(--color-pine-500)] enabled:active:translate-y-1'
        : 'mb-[3px] w-16 rounded-[13px] text-[17px] shadow-[0_3px_0_var(--color-pine-500)] enabled:active:translate-y-[3px]'"
      @click="addClicked"
    >
      <template v-if="c.busy"><UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" /><span class="sr-only">Adding</span></template>
      <template v-else>Add</template>
    </button>
  </div>
</template>
