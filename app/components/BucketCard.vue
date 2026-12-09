<script setup lang="ts">
import { elapsedPercent } from '#shared/utils/alerts'
import { NO_BUDGET, savingsState, spendPace, spendState } from '#shared/utils/status'

interface B {
  id: number, name: string, kind: 'spend' | 'savings', period: 'monthly' | 'yearly' | null, isFallback: boolean,
  amountCents: number | null,
  subcategories: { id: number, name: string, archived: boolean }[]
  spend: { spentCents: number, availableCents: number, percent: number | null } | null
  savings: { progressCents: number, targetCents: number, totalCents: number, percent: number | null } | null
}
const props = defineProps<{ bucket: B, today: string, otherCount?: number, otherCents?: number }>()

const elapsed = computed(() => elapsedPercent(props.bucket.period ?? 'yearly', props.today))
const sp = computed(() => props.bucket.spend)
const sv = computed(() => props.bucket.savings)
const status = computed(() => sp.value ? spendState(sp.value.percent, sp.value.spentCents, sp.value.availableCents)
  : sv.value ? savingsState(sv.value.progressCents, sv.value.targetCents, elapsed.value) : NO_BUDGET)
const pace = computed(() => sp.value ? spendPace(sp.value.percent, elapsed.value) : null)
const over = computed(() => (sp.value ? sp.value.spentCents - sp.value.availableCents : 0))
const barPercent = computed(() => sp.value ? sp.value.percent : sv.value?.percent ?? 0)
const left = computed(() => sp.value ? sp.value.availableCents - sp.value.spentCents : 0)
const behind = computed(() => sv.value ? Math.round(sv.value.targetCents * elapsed.value / 100) - sv.value.progressCents : 0)
const label = computed(() => `${props.bucket.name}, ${barPercent.value ?? 0}% used, ${status.value.label}`)
const subs = computed(() => props.bucket.subcategories.filter(s => !s.archived))
</script>

<template>
  <!-- Other: dashed, no bar -->
  <section v-if="bucket.isFallback" class="rounded-2xl border-[2.5px] border-dashed border-pine p-6">
    <div class="flex items-baseline justify-between gap-2">
      <h2 class="text-2xl">{{ bucket.name }}</h2>
      <span class="text-sm text-moss">No budget</span>
    </div>
    <p class="mt-3"><span class="num text-4xl">{{ dollars(otherCents ?? 0) }}</span> <span class="text-moss">tracked</span></p>
    <div class="mt-3"><StatusChip :status="NO_BUDGET" /></div>
    <p v-if="otherCount" class="mt-3 flex items-center gap-2 text-sm"><UIcon name="i-heroicons-information-circle" class="size-5" />{{ otherCount === 1 ? 'One entry is' : `${otherCount} entries are` }} waiting to be sorted into a bucket.</p>
  </section>

  <section v-else class="sticker-card p-6">
    <div class="flex items-baseline justify-between gap-2">
      <h2 class="text-2xl">{{ bucket.name }}</h2>
      <span class="text-sm text-moss">{{ bucket.kind === 'savings' ? 'Yearly target' : `${bucket.period === 'monthly' ? 'Monthly' : 'Yearly'}` }} · {{ dollars(bucket.amountCents ?? 0) }}</span>
    </div>

    <template v-if="sp">
      <p class="mt-3"><span class="num text-4xl">{{ dollars(sp.spentCents) }}</span> <span class="text-moss">of {{ dollars(sp.availableCents) }} used</span></p>
      <BucketBar class="mt-3" :percent="barPercent" :overspent="status.overspent" :tone="status.tone" :pace="elapsed" :label="label" />
      <div class="mt-3 flex flex-wrap gap-2">
        <StatusChip :status="status" />
        <StatusChip v-if="status.overspent" :status="{ label: `${dollars(over)} over`, icon: 'i-heroicons-exclamation-triangle', tone: 'tomato' }" />
        <StatusChip v-else-if="pace" :status="pace" />
      </div>
      <p class="mt-3 flex items-center gap-2 text-sm">
        <UIcon :name="status.overspent ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-check-circle'" class="size-5 shrink-0" />
        <span v-if="status.overspent">Overspent by {{ formatCents(over) }}. {{ Math.round(elapsed) }}% of the {{ bucket.period === 'monthly' ? 'month' : 'year' }} gone.</span>
        <span v-else>{{ dollars(left) }} left. Used {{ sp.percent ?? 0 }}% with {{ Math.round(elapsed) }}% of the {{ bucket.period === 'monthly' ? 'month' : 'year' }} gone.</span>
      </p>
      <p class="mt-1 flex items-center gap-2 text-sm text-moss"><UIcon name="i-heroicons-clock" class="size-5 shrink-0" />{{ bucket.period === 'monthly' ? 'Unspent or overspent money carries forward within the year' : 'Resets Jan 1, nothing carries over' }}</p>
    </template>

    <template v-else-if="sv">
      <p class="mt-3"><span class="num text-4xl">{{ dollars(sv.progressCents) }}</span> <span class="text-moss">saved this year</span></p>
      <BucketBar class="mt-3" :percent="barPercent" :tone="status.tone" :pace="elapsed" :label="label" />
      <div class="mt-3"><StatusChip :status="status" /></div>
      <p v-if="status.key === 'behind'" class="mt-3 flex items-center gap-2 text-sm"><UIcon name="i-heroicons-arrow-trending-down" class="size-5 shrink-0" />Behind pace by {{ dollars(behind) }}.</p>
      <p class="mt-1 flex items-center gap-2 text-sm"><UIcon name="i-heroicons-plus-circle" class="size-5 shrink-0" />{{ dollars(sv.totalCents) }} saved all time</p>
      <p class="mt-1 flex items-center gap-2 text-sm text-moss"><UIcon name="i-heroicons-clock" class="size-5 shrink-0" />This year resets in January. All time keeps counting.</p>
    </template>

    <ul v-if="subs.length" class="mt-4 flex flex-wrap gap-2 border-t-2 border-sage-deep pt-4">
      <li v-for="s in subs" :key="s.id" class="rounded-full border-2 border-pine bg-white px-3 py-0.5 text-sm">{{ s.name }}</li>
    </ul>
  </section>
</template>
