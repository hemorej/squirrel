<script setup lang="ts">
const { clear } = useUserSession()
const push = usePush()

const c = useEntryComposer()
// nothing sent, waiting or recorded: the mascot has room to chat
const quiet = computed(() => !c.done.length && c.boxes.every(b => !b.busy && !b.error && !b.result))

// The composer grows with its boxes, so leave that much room under the results.
const form = ref<HTMLFormElement>()
const formHeight = ref(0)
onMounted(() => {
  const observer = new ResizeObserver(() => { formHeight.value = form.value?.offsetHeight ?? 0 })
  observer.observe(form.value!)
  onBeforeUnmount(() => observer.disconnect())
})

async function signOut() {
  await clear()
  await navigateTo('/login')
}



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
onMounted(() => {
  const wide = matchMedia('(min-width: 768px)')
  const redirect = () => {
    if (wide.matches && !matchMedia('(display-mode: standalone)').matches) navigateTo('/overview', { replace: true })
  }
  redirect()
  wide.addEventListener('change', redirect)
  onBeforeUnmount(() => wide.removeEventListener('change', redirect))
})

// Keep the composer above the on-screen keyboard.
const keyboard = ref(0)
onMounted(() => {
  const vv = window.visualViewport
  if (!vv) return
  const update = () => { keyboard.value = Math.max(0, window.innerHeight - vv.height - vv.offsetTop) }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  onBeforeUnmount(() => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) })
})
</script>

<template>
  <main class="phone-only mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-44 pt-[max(1.5rem,env(safe-area-inset-top))]" :style="formHeight ? { paddingBottom: `${formHeight + 16}px` } : undefined">
    <header class="flex items-center justify-between">
      <div class="flex items-center gap-2"><img src="/acorn.png" alt="" class="size-8"><h1 class="text-3xl">Squirrel</h1></div>
      <button type="button" class="min-h-11 font-extrabold underline" @click="signOut">Sign out</button>
    </header>

    <div class="mt-auto flex flex-col gap-4 pt-8" aria-live="polite">
      <!-- One-time alerts card -->
      <section v-if="push.state.value === 'off' && quiet" class="sticker-card flex flex-col items-center gap-3 p-4 text-center">
        <p class="font-display text-xl">Want a nudge when a budget runs low?</p>
        <UButton icon="i-heroicons-bell" size="xl" @click="push.enable()">Enable alerts</UButton>
      </section>

      <EntryResults :c="c" />

      <div v-if="quiet">
        <div class="flex items-end gap-3">
          <img src="/mascot.png" alt="" class="size-28 shrink-0">
          <p class="pb-4 font-display text-xl text-moss">{{ quip }}</p>
        </div>
        <AcornPile v-if="c.boxes.length > 1" :count="c.boxes.length - 1" class="pl-2" />
      </div>
      <div v-else-if="c.boxes.length > 1" class="flex items-end gap-2">
        <img src="/mascot.png" alt="" class="size-14 shrink-0">
        <AcornPile :count="c.boxes.length - 1" />
      </div>

      <p v-if="push.state.value === 'needs-install'" class="text-sm text-moss">To get alerts, add Squirrel to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>
      <p v-else-if="push.state.value === 'denied'" class="text-sm text-moss">Alerts are blocked. Allow notifications for Squirrel in your device settings.</p>
      <p v-if="push.message.value" class="text-sm text-moss">{{ push.message.value }}</p>
    </div>

    <!-- Composer pinned to the bottom, above the keyboard -->
    <form ref="form" class="fixed inset-x-0 z-10 mx-auto max-w-md bg-sage px-5 pt-3" :style="{ bottom: `${keyboard}px`, paddingBottom: keyboard ? '0.75rem' : 'max(5rem, calc(env(safe-area-inset-bottom) + 2rem))' }" @submit.prevent="c.send()">
      <EntryBoxes :c="c" placeholder="20$ moineau cafe, dec 5" autofocus />
    </form>
  </main>
</template>
