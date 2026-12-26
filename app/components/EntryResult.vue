<script setup lang="ts">
import { elapsedPercent } from '#shared/utils/alerts'
import { NO_BUDGET, savingsState, spendState } from '#shared/utils/status'
import type { EntryItem } from '~/composables/useEntryComposer'

// What came back for one box of text: the busy, error, question, undo and "Stashed!" states.
// `links` turns the budget and subcategory into links to the Budgets page, which only the desktop layout has.
const props = defineProps<{ c: EntryItem, links?: boolean }>()
const c = props.c

const sm = computed(() => c.result?.summary)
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
  <div>
        <div v-if="c.busy" class="flex items-center gap-3"><img src="/mascot.png" alt="" class="size-20 shrink-0"><p class="flex items-center gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-clock" class="size-5" />Stashing it…</p></div>

        <div v-else-if="c.error" class="sticker-card flex items-start gap-3 p-4" role="alert">
          <img src="/mascot.png" alt="" class="size-20 shrink-0">
          <div class="flex flex-col gap-1">
            <p class="flex items-center gap-1 font-display text-xl text-tomato-text"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Nothing was recorded.</p>
            <p class="text-sm text-moss">{{ c.error }} Your text is still here.</p>
            <UButton size="xl" variant="outline" class="mt-1 self-start" @click="c.send()">Try again</UButton>
          </div>
        </div>

        <section v-else-if="c.result?.status === 'propose'" class="sticker-card flex flex-col gap-3 p-4">
          <div class="flex items-start gap-3">
            <img src="/mascot.png" alt="" class="size-20 shrink-0">
            <p class="flex items-start gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-question-mark-circle" class="mt-1 size-5 shrink-0" />{{ c.result.reply }}</p>
          </div>
          <label class="flex flex-col gap-1 font-extrabold">Category name<input v-model="c.categoryName" name="category" maxlength="60" class="field text-[17px]"></label>
          <p v-if="c.answerError" class="text-sm text-tomato-text" role="alert">{{ c.answerError }}</p>
          <UButton size="xl" class="min-h-15 justify-center" :disabled="!c.categoryName.trim()" @click="c.answer('create')">Create {{ c.categoryName.trim() || 'category' }}</UButton>
          <UButton size="xl" variant="outline" class="min-h-15 justify-center" @click="c.answer('other')">Send to Other</UButton>
        </section>

        <div v-else-if="c.result && c.undone" class="sticker-card flex items-center gap-3 p-4">
          <img src="/mascot.png" alt="" class="size-20 shrink-0">
          <p class="flex items-start gap-2 font-display text-xl"><UIcon name="i-heroicons-arrow-uturn-left" class="mt-1 size-5 shrink-0" />Removed. Your text is back in the box.</p>
        </div>

        <div v-else-if="c.result?.status === 'clarify'" class="sticker-card flex items-start gap-3 p-4">
          <img src="/mascot.png" alt="" class="size-20 shrink-0">
          <p class="flex items-start gap-2 font-display text-xl text-lake-text"><UIcon name="i-heroicons-question-mark-circle" class="mt-1 size-5 shrink-0" /><span class="whitespace-pre-line">{{ c.result.reply }}</span></p>
        </div>

        <div v-else-if="c.result">
          <section class="sticker-card flex flex-col gap-3 p-5">
            <div class="flex items-center justify-between gap-3">
              <p class="flex items-center gap-2 font-display text-2xl" :class="state?.overspent ? 'text-tomato-text' : 'text-leaf-text'"><UIcon :name="state?.overspent ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-check-circle'" class="size-7" />Stashed!</p>
              <img src="/mascot.png" alt="" class="size-14 shrink-0">
            </div>
            <template v-if="sm">
              <p><span class="num text-4xl">{{ signedAmount(sm.type, sm.amountCents) }}</span> <span v-if="sm.merchant" class="ml-1 text-xl font-extrabold">{{ sm.merchant }}</span></p>
              <p class="text-moss">{{ shortDate(sm.occurredOn) }} ·
                <NuxtLink v-if="links" :to="`/budgets#budget-${sm.bucketId}`" class="font-extrabold underline">{{ sm.bucket }}</NuxtLink><template v-else>{{ sm.bucket }}</template>
                <template v-if="sm.subcategory"> › <NuxtLink v-if="links" :to="`/budgets#subcategory-${sm.subcategoryId}`" class="font-extrabold underline">{{ sm.subcategory }}</NuxtLink><template v-else>{{ sm.subcategory }}</template></template>
                · {{ typeLabel[sm.type]?.label }}</p>
              <div v-if="state && !sm.isFallback && !sm.noBudget" class="border-t-2 border-sage-deep pt-3">
                <div class="flex items-baseline justify-between"><p class="font-display text-xl">{{ sm.bucket }}</p><p class="text-sm text-moss">{{ sm.kind === 'savings' ? 'Yearly · savings' : `${sm.period === 'monthly' ? 'Monthly' : 'Yearly'} · spend` }}</p></div>
                <p class="mt-1 font-extrabold">{{ usedLine }}</p>
                <BudgetBar class="mt-2" :percent="barPercent" :overspent="state.overspent" :tone="state.tone" :pace="elapsed" :label="label" />
                <div class="mt-3 flex flex-wrap items-center gap-3"><StatusChip :status="state" /><span class="text-moss">{{ summaryLine }}</span></div>
              </div>
              <div v-else-if="sm.isFallback || sm.noBudget" class="border-t-2 border-sage-deep pt-3"><StatusChip :status="NO_BUDGET" /></div>
            </template>
            <p v-else class="whitespace-pre-line">{{ c.result.reply }}</p>
            <p v-if="c.stale && !sm?.isFallback && !sm?.noBudget" class="flex items-center gap-1 text-sm text-tomato-text" role="alert"><UIcon name="i-heroicons-exclamation-triangle" class="size-5 shrink-0" />Could not refresh these figures, so they may be out of date.</p>
            <p v-if="c.undoError" class="text-sm text-tomato-text" role="alert">{{ c.undoError }}</p>
            <UButton v-if="c.result.entryId" variant="outline" size="xl" icon="i-heroicons-arrow-uturn-left" class="min-h-15 justify-center" :disabled="c.undoing" @click="c.undo()">Undo</UButton>
          </section>
        </div>
  </div>
</template>
