<script setup lang="ts">
const signOut = useSignOut()
const push = usePush()

const c = useEntryComposer()
// nothing sent, waiting or recorded: the mascot has room to chat
const quiet = computed(() => !c.done.length && c.boxes.every(b => !b.busy && !b.error && !b.result))

// The composer grows with its boxes. Pinned, that much room is left under the results; at rest, it decides whether the squirrel fits.
const header = ref<HTMLElement>()
const form = ref<HTMLFormElement>()
const slot = ref<HTMLElement>()
const bubble = ref<HTMLElement>()
const headerBottom = ref(0)
const formHeight = ref(0)
const slotHeight = ref(0)
const bubbleHeight = ref(0)
onMounted(() => {
  const observer = new ResizeObserver(() => {
    headerBottom.value = header.value ? header.value.offsetTop + header.value.offsetHeight : 0
    formHeight.value = form.value?.offsetHeight ?? 0
    // gone while the keyboard is open: keep the last height
    if (slot.value) slotHeight.value = slot.value.offsetHeight
    if (bubble.value) bubbleHeight.value = bubble.value.offsetHeight
  })
  // the keyboard changes only the form's padding, which the default content box leaves out
  for (const el of [header.value!, form.value!, slot.value, bubble.value]) if (el) observer.observe(el, { box: 'border-box' })
  for (const el of [slot, bubble]) watch(el, (now) => { if (now) observer.observe(now, { box: 'border-box' }) })
  onBeforeUnmount(() => observer.disconnect())
})

// Little messages in the squirrel's speech bubble while the box is empty. A new one is picked on load and after each stash.
// Little messages beside the mascot while the box is empty. A new one is picked on load and after each stash.
const quips = [
  'Hello, friend! What did you stash today?',
  'Good to see you. Got any receipts?',
  'Nuts to the budget? Not on my watch.',
  'Acorn-ing to my records, you’re doing great.',
  'Don’t go nuts. Just log it.',
  'Saving for a rainy day, one acorn at a time.',
  'I’m not hoarding, I’m budgeting.',
  'Tree-mendous work keeping track!',
  'Another day, another acorn.',
  'Spending is fine. Forgetting to log it is the real crime.',
  'Fur real, every little entry helps.',
  'Winter is coming. So is your coffee receipt.',
  'I’ve got a nose for a good deal.',
  'Squirrel away a little today.',
  'Quick, before you forget what that cost!',
  'Whisker-free finances start here.',
]
const quip = ref(quips[0]!)
function pickQuip() {
  const others = quips.filter(q => q !== quip.value)
  quip.value = others[Math.floor(Math.random() * others.length)]!
}
onMounted(pickQuip)
watch(() => c.recorded, pickQuip)

// On desktop the Overview is home, and it has the same entry box.
// The .phone-only class hides this page on desktop until the redirect happens, so keep their media queries in step.
// Someone who chooses to stay, to keep unsent entries, must still see the page.
const stayed = ref(false)
onMounted(() => {
  const wide = matchMedia('(min-width: 1024px)')
  const redirect = async () => {
    if (wide.matches && !matchMedia('(display-mode: standalone)').matches) stayed.value = !!(await navigateTo('/overview', { replace: true }))
  }
  redirect()
  wide.addEventListener('change', redirect)
  onBeforeUnmount(() => wide.removeEventListener('change', redirect))
})

// Keep the composer above the on-screen keyboard.
const keyboard = ref(0)
const screenHeight = ref(0)
onMounted(() => {
  const vv = window.visualViewport
  const update = () => {
    screenHeight.value = window.innerHeight
    if (vv) keyboard.value = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
  }
  update()
  window.addEventListener('resize', update)
  vv?.addEventListener('resize', update)
  vv?.addEventListener('scroll', update)
  onBeforeUnmount(() => {
    window.removeEventListener('resize', update)
    vv?.removeEventListener('resize', update)
    vv?.removeEventListener('scroll', update)
  })
})

// The squirrel row is 124px and overlaps the form by 7px. It goes when there is not 8px to spare above and below: the form always wins.
// The bubble sits 33px up in the row, so a long message rises above it. The row and form are centred, so that rise needs room on both sides.
const squirrelFits = computed(() => {
  const below = keyboard.value || slotHeight.value + 53
  const rise = Math.max(0, bubbleHeight.value + 33 - 124)
  return screenHeight.value - below - headerBottom.value >= 124 - 7 + formHeight.value + 2 * (rise + 8)
})

const mainStyle = computed(() => {
  if (quiet.value) return { minHeight: `calc(100dvh - ${keyboard.value}px)` }
  // the form's own 12px top padding makes this 20px between the results and the input
  return formHeight.value ? { paddingBottom: `${formHeight.value + 8}px` } : undefined
})
// a phone on its side has no height to spare: leave just the note's room
const pinnedSpace = computed(() => screenHeight.value < 500
  ? 'max(76px, calc(env(safe-area-inset-bottom) + 56px))'
  : 'max(144px, calc(env(safe-area-inset-bottom) + 124px))')
const formStyle = computed(() => quiet.value
  ? undefined
  : { bottom: `${keyboard.value}px`, paddingBottom: keyboard.value ? '0.75rem' : pinnedSpace.value })
</script>

<template>
  <main :class="[{ 'phone-only': !stayed }, quiet ? '' : 'min-h-dvh pb-44']" class="mx-auto flex max-w-md flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))]" :style="mainStyle">
    <header ref="header" class="flex items-center justify-between">
      <div class="flex items-center gap-2"><img src="/acorn.png" alt="" class="size-8"><h1 class="text-3xl">Squirrel</h1></div>
      <button type="button" class="min-h-11 font-extrabold underline" @click="signOut">Sign out</button>
    </header>

    <div :class="{ 'mt-auto pt-8': !quiet }" aria-live="polite">
      <EntryResults :c="c" compact />
    </div>

    <!-- One form in both layouts, so it keeps the focus and the keyboard stays open -->
    <div class="relative" :class="quiet ? ['flex flex-1 flex-col justify-center', { 'pb-[53px]': !keyboard }] : ''">
      <!-- without room it is hidden, not removed, so the bubble can still be measured -->
      <div
        v-if="quiet" class="pointer-events-none flex items-end gap-[18px] pl-2.5"
        :class="squirrelFits ? 'relative z-[1] -mb-[7px] h-[124px]' : 'invisible absolute inset-x-0 top-0 h-0 overflow-hidden'"
      >
        <img src="/mascot.png" alt="" class="size-[124px] shrink-0">
        <div ref="bubble" class="relative mb-[33px] min-w-0 flex-1 rounded-[16px] border-[2.5px] border-pine bg-white px-3.5 py-3">
          <svg aria-hidden="true" width="16" height="22" viewBox="0 0 16 22" class="absolute -left-3.5 bottom-[26px]">
            <path d="M16 1 2 13l14 7z" class="fill-white" />
            <path d="M14 2.5 2 13l12 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
          </svg>
          <p class="font-display text-[19px] leading-[25px]">{{ quip }}</p>
        </div>
      </div>

      <!-- Pinned to the bottom, above the keyboard, once there is something to show -->
      <form ref="form" :class="{ 'fixed inset-x-0 z-10 mx-auto max-w-md bg-sage px-5 pt-3': !quiet }" :style="formStyle" @submit.prevent="c.send()">
        <EntryBoxes :c="c" placeholder="20$ moineau cafe, dec 5" autofocus />
      </form>
    </div>

    <!-- A fixed height, so the form does not move when the alert state loads. Anything taller grows upward. -->
    <div
      v-if="!keyboard" ref="slot" aria-live="polite"
      class="flex h-[max(68px,calc(env(safe-area-inset-bottom)+48px))] shrink-0 flex-col justify-end gap-2 pb-[max(28px,calc(env(safe-area-inset-bottom)+8px))] *:shrink-0"
      :class="{ 'fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md px-5': !quiet }"
    >
      <!-- One-time alerts card -->
      <section v-if="push.state.value === 'off' && quiet" class="flex items-center justify-between gap-3 rounded-[14px] border-2 border-sage-deep bg-white/60 py-1.5 pl-3 pr-1.5">
        <p class="text-sm leading-5 text-moss">Want a nudge when a budget runs low?</p>
        <UButton icon="i-heroicons-bell" color="neutral" variant="soft" class="min-h-11 shrink-0 border-[1.5px] border-pine/40 font-extrabold" @click="push.enable()">Enable alerts</UButton>
      </section>
      <p v-if="push.state.value === 'needs-install'" class="text-sm text-moss">To get alerts, add Squirrel to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>
      <p v-else-if="push.state.value === 'denied'" class="text-sm text-moss">Alerts are blocked. Allow notifications for Squirrel in your device settings.</p>
      <p v-if="push.message.value" class="text-sm text-moss">{{ push.message.value }}</p>
    </div>
  </main>
</template>
