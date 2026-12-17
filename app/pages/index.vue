<script setup lang="ts">
import { elapsedPercent } from '#shared/utils/alerts'
import { NO_BUDGET, savingsState, spendState } from '#shared/utils/status'
const { clear } = useUserSession()
const push = usePush()

const text = ref('')
const busy = ref(false)
const error = ref('')
const result = ref<{ status: 'recorded' | 'clarify' | 'propose', reply: string, entryId: number | null, summary?: any, clientId?: string, category?: string } | null>(null)
// the answer to "create this category?"
const categoryName = ref('')
const answerError = ref('')
let sentText = ''
const undone = ref(false)

// Resending the same text after a failure reuses the id, so it cannot be recorded twice.
let attempt: { text: string, clientId: string } | null = null

async function send() {
  const value = text.value.trim()
  if (!value || busy.value) return
  if (attempt?.text !== value) attempt = { text: value, clientId: crypto.randomUUID() }
  sentText = value
  busy.value = true
  error.value = ''
  result.value = null
  undone.value = false
  try {
    result.value = await $fetch('/api/messages', { method: 'POST', body: { clientId: attempt.clientId, text: value } })
    attempt = null
    // keep the text after a question, so it can be completed and sent again
    if (result.value?.status === 'recorded') { text.value = ''; pickQuip() }
    if (result.value?.status === 'propose') { categoryName.value = result.value.category ?? ''; answerError.value = '' }
  }
  catch (e: any) {
    error.value = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; send it again.'
  }
  finally {
    busy.value = false
  }
}

async function answer(choice: 'create' | 'other') {
  const proposal = result.value
  if (!proposal?.clientId || busy.value) return
  busy.value = true
  answerError.value = ''
  try {
    result.value = await $fetch(`/api/messages/${proposal.clientId}/resolve`, { method: 'POST', body: { choice, name: categoryName.value.trim() || undefined } })
    text.value = ''
    pickQuip()
  }
  catch (e: any) {
    result.value = proposal
    answerError.value = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; try again.'
  }
  finally {
    busy.value = false
  }
}

async function undo() {
  const id = result.value?.entryId
  if (!id) return
  try {
    await $fetch(`/api/entries/${id}`, { method: 'DELETE' })
    undone.value = true
    text.value = sentText // Undo puts the original text back in the box
  }
  catch {
    error.value = 'Undo failed. Try again.'
  }
}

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

// Desktop is for browsing and editing; logging lives on the phone.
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

const sm = computed(() => result.value?.summary)
const elapsed = computed(() => sm.value ? elapsedPercent(sm.value.period ?? 'yearly', sm.value.occurredOn) : 0)
const state = computed(() => {
  const m = sm.value
  if (!m) return null
  if (m.spend) return spendState(m.spend.percent, m.spend.spentCents, m.spend.availableCents)
  if (m.savings) return savingsState(m.savings.progressCents, m.savings.targetCents, elapsed.value)
  return NO_BUDGET
})
const barPercent = computed(() => sm.value?.spend?.percent ?? sm.value?.savings?.percent ?? 0)
const summaryLine = computed(() => {
  const m = sm.value
  if (!m) return ''
  if (m.spend) return state.value?.overspent ? `Overspent by ${dollars(m.spend.spentCents - m.spend.availableCents)}` : `${dollars(m.spend.availableCents - m.spend.spentCents)} left`
  if (m.savings) return `${dollars(m.savings.totalCents)} saved in total`
  return 'No budget'
})
const usedLine = computed(() => {
  const m = sm.value
  if (m?.spend) return `${dollars(m.spend.spentCents)} of ${dollars(m.spend.availableCents)} used`
  if (m?.savings) return `${dollars(m.savings.progressCents)} of ${dollars(m.savings.targetCents)} saved this year`
  return ''
})
const label = computed(() => (sm.value && state.value ? `${sm.value.bucket}, ${barPercent.value}% used, ${state.value.label}` : ''))
</script>

<template>
  <main class="phone-only mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-44 pt-[max(1.5rem,env(safe-area-inset-top))]">
    <header class="flex items-center justify-between">
      <div class="flex items-center gap-2"><img src="/acorn.png" alt="" class="size-8"><h1 class="text-3xl">Squirrel</h1></div>
      <button type="button" class="min-h-11 font-extrabold underline" @click="signOut">Sign out</button>
    </header>

    <div class="mt-auto flex flex-col gap-4 pt-8" aria-live="polite">
      <!-- One-time alerts card -->
      <section v-if="push.state.value === 'off' && !result && !busy && !error" class="sticker-card flex flex-col items-center gap-3 p-4 text-center">
        <p class="font-display text-xl">Want a nudge when a bucket runs low?</p>
        <UButton icon="i-heroicons-bell" size="xl" @click="push.enable()">Enable alerts</UButton>
      </section>

      <div v-if="busy" class="flex items-center gap-3"><img src="/mascot.png" alt="" class="size-20 shrink-0"><p class="flex items-center gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-clock" class="size-5" />Stashing it…</p></div>

      <div v-else-if="error" class="sticker-card flex items-start gap-3 p-4" role="alert">
        <img src="/mascot.png" alt="" class="size-20 shrink-0">
        <div class="flex flex-col gap-1">
          <p class="flex items-center gap-1 font-display text-xl text-tomato-text"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Nothing was recorded.</p>
          <p class="text-sm text-moss">{{ error }} Your text is still here.</p>
          <UButton size="xl" variant="outline" class="mt-1 self-start" @click="send">Try again</UButton>
        </div>
      </div>

      <section v-else-if="result?.status === 'propose'" class="sticker-card flex flex-col gap-3 p-4">
        <div class="flex items-start gap-3">
          <img src="/mascot.png" alt="" class="size-20 shrink-0">
          <p class="flex items-start gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-question-mark-circle" class="mt-1 size-5 shrink-0" />{{ result.reply }}</p>
        </div>
        <label class="flex flex-col gap-1 font-extrabold">Category name<input v-model="categoryName" name="category" maxlength="60" class="field text-[17px]"></label>
        <p v-if="answerError" class="text-sm text-tomato-text" role="alert">{{ answerError }}</p>
        <UButton size="xl" class="min-h-15 justify-center" :disabled="!categoryName.trim()" @click="answer('create')">Create {{ categoryName.trim() || 'category' }}</UButton>
        <UButton size="xl" variant="outline" class="min-h-15 justify-center" @click="answer('other')">Send to Other</UButton>
      </section>

      <div v-else-if="result && undone" class="sticker-card flex items-center gap-3 p-4">
        <img src="/mascot.png" alt="" class="size-20 shrink-0">
        <p class="flex items-start gap-2 font-display text-xl"><UIcon name="i-heroicons-arrow-uturn-left" class="mt-1 size-5 shrink-0" />Removed. Your text is back in the box.</p>
      </div>

      <div v-else-if="result?.status === 'clarify'" class="sticker-card flex items-start gap-3 p-4">
        <img src="/mascot.png" alt="" class="size-20 shrink-0">
        <p class="flex items-start gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-question-mark-circle" class="mt-1 size-5 shrink-0" /><span class="whitespace-pre-line">{{ result.reply }}</span></p>
      </div>

      <div v-else-if="result">
        <section class="sticker-card flex flex-col gap-3 p-5">
          <div class="flex items-center justify-between gap-3">
            <p class="flex items-center gap-2 font-display text-2xl" :class="state?.overspent ? 'text-tomato-text' : 'text-leaf-text'"><UIcon :name="state?.overspent ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-check-circle'" class="size-7" />Stashed!</p>
            <img src="/mascot.png" alt="" class="size-14 shrink-0">
          </div>
          <template v-if="sm">
            <p><span class="num text-4xl">{{ signedAmount(sm.type, sm.amountCents) }}</span> <span v-if="sm.merchant" class="ml-1 text-xl font-extrabold">{{ sm.merchant }}</span></p>
            <p class="text-moss">{{ shortDate(sm.occurredOn) }} · {{ sm.bucket }}<template v-if="sm.subcategory"> › {{ sm.subcategory }}</template> · {{ typeLabel[sm.type]?.label }}</p>
            <div v-if="state && !sm.isFallback && !sm.noBudget" class="border-t-2 border-sage-deep pt-3">
              <div class="flex items-baseline justify-between"><p class="font-display text-xl">{{ sm.bucket }}</p><p class="text-sm text-moss">{{ sm.kind === 'savings' ? 'Yearly · savings' : `${sm.period === 'monthly' ? 'Monthly' : 'Yearly'} · spend` }}</p></div>
              <p class="mt-1 font-extrabold">{{ usedLine }}</p>
              <BucketBar class="mt-2" :percent="barPercent" :overspent="state.overspent" :tone="state.tone" :pace="elapsed" :label="label" />
              <div class="mt-3 flex flex-wrap items-center gap-3"><StatusChip :status="state" /><span class="text-moss">{{ summaryLine }}</span></div>
            </div>
            <div v-else-if="sm.isFallback || sm.noBudget" class="border-t-2 border-sage-deep pt-3"><StatusChip :status="NO_BUDGET" /></div>
          </template>
          <p v-else class="whitespace-pre-line">{{ result.reply }}</p>
          <UButton v-if="result.entryId" variant="outline" size="xl" icon="i-heroicons-arrow-uturn-left" class="min-h-15 justify-center" @click="undo">Undo</UButton>
        </section>
      </div>

      <div v-else-if="!busy" class="flex items-end gap-3">
        <img src="/mascot.png" alt="" class="size-28 shrink-0">
        <p class="pb-4 font-display text-xl text-moss">{{ quip }}</p>
      </div>

      <p v-if="push.state.value === 'needs-install'" class="text-sm text-moss">To get alerts, add Squirrel to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>
      <p v-else-if="push.state.value === 'denied'" class="text-sm text-moss">Alerts are blocked. Allow notifications for Squirrel in your device settings.</p>
      <p v-if="push.message.value" class="text-sm text-moss">{{ push.message.value }}</p>
    </div>

    <!-- Composer pinned to the bottom, above the keyboard -->
    <form class="fixed inset-x-0 z-10 mx-auto flex max-w-md items-end gap-3 bg-sage px-5 pt-3" :style="{ bottom: `${keyboard}px`, paddingBottom: keyboard ? '0.75rem' : 'max(5rem, calc(env(safe-area-inset-bottom) + 2rem))' }" @submit.prevent="send">
      <label for="entry" class="sr-only">New entry</label>
      <textarea
        id="entry" v-model="text" rows="2" maxlength="500" :disabled="busy" placeholder="20$ moineau cafe, dec 5" autofocus
        class="field max-h-28 min-h-16 flex-1 resize-none text-[17px] leading-6"
      />
      <UButton type="submit" size="xl" :loading="busy" :disabled="busy || !text.trim()" class="h-16 w-24 justify-center">{{ busy ? 'Adding' : 'Add' }}</UButton>
    </form>
  </main>
</template>
