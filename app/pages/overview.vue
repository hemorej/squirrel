<script setup lang="ts">
import { elapsedPercent } from '#shared/utils/alerts'
definePageMeta({ layout: 'desktop' })

const [{ data: bucketData, refresh: refreshBuckets, error: bucketError }, { data: entryData, refresh: refreshEntries, error: entryError }] = await Promise.all([
  useFetch('/api/buckets'),
  useFetch('/api/entries', { query: { year: new Date().getFullYear(), limit: 5 } }),
])
const data = useLastLoaded(bucketData)
const ent = useLastLoaded(entryData)
const year = computed(() => Number(data.value?.today.slice(0, 4)))

// Log an entry from a line of text, as on the phone. The figures below catch up when one is recorded, removed or moves to a new bucket.
const c = useEntryComposer()
watch(() => c.recorded, () => Promise.all([refreshBuckets(), refreshEntries()]))

const today = computed(() => data.value?.today ?? '')
// The built-in Other bucket always comes after the custom ones.
const active = computed(() => (data.value?.buckets.filter(b => !b.archived) ?? []).sort((a, b) => Number(a.isFallback) - Number(b.isFallback)))
const yearPct = computed(() => (today.value ? Math.round(elapsedPercent('yearly', today.value)) : 0))
const bucketOf = (id: number) => ent.value?.buckets.find(b => b.id === id)
const subName = (id: number | null) => ent.value?.subcategories.find(s => s.id === id)?.name
const recent = computed(() => ent.value?.entries ?? [])

// "Needs a look": overspent or behind pace
const attention = computed(() => {
  const items: { key: string, icon: string, tone: string, title: string, detail: string, to: string, action: string }[] = []
  for (const b of active.value) {
    if (b.spend && (b.spend.availableCents <= 0 ? b.spend.spentCents > 0 : b.spend.spentCents > b.spend.availableCents)) {
      const over = b.spend.spentCents - b.spend.availableCents
      items.push({ key: `o${b.id}`, icon: 'i-heroicons-exclamation-triangle', tone: 'bg-tomato-tint text-tomato-text', title: `${b.name} is ${dollars(over)} over`, detail: `Budget ${dollars(b.spend.availableCents)}, used ${dollars(b.spend.spentCents)}`, to: '/buckets', action: 'Open bucket' })
    }
    if (b.savings && b.savings.targetCents > 0) {
      const gap = Math.round(b.savings.targetCents * elapsedPercent('yearly', today.value) / 100) - b.savings.progressCents
      if (gap > b.savings.targetCents * 0.1) items.push({ key: `s${b.id}`, icon: 'i-heroicons-arrow-trending-down', tone: 'bg-pumpkin-tint text-pumpkin-text', title: `${b.name} is ${dollars(gap)} behind pace`, detail: `${dollars(b.savings.progressCents)} saved, about ${dollars(b.savings.progressCents + gap)} expected by now`, to: '/buckets', action: 'Open bucket' })
    }
  }
  return items
})
</script>

<template>
  <div>
    <h1 class="text-4xl">Overview</h1>
    <p v-if="data" class="text-moss">Where every bucket stands as of {{ shortDate(today) }}, {{ year }}</p>
    <p v-if="bucketError || entryError" class="mt-2 flex items-center gap-1 font-bold text-tomato-text" role="alert"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Could not load the latest figures. Reload to try again.</p>

    <form class="sticker-card mt-6 flex items-end gap-3 p-4" @submit.prevent="c.send()">
      <label for="entry" class="sr-only">New entry</label>
      <textarea
        id="entry" v-model="c.text" rows="1" maxlength="500" :disabled="c.busy" placeholder="Log something: 20$ moineau cafe, dec 5"
        class="field min-h-12 flex-1 resize-none py-2.5 text-[17px] leading-6" @keydown.enter.exact.prevent="c.send()"
      />
      <UButton type="submit" size="xl" :loading="c.busy" :disabled="c.busy || !c.text.trim()" class="h-12 w-24 justify-center">{{ c.busy ? 'Adding' : 'Add' }}</UButton>
    </form>
    <div v-if="c.busy || c.error || c.result" class="mt-4 max-w-xl" aria-live="polite"><EntryResult :c="c" links /></div>

    <div v-if="data" class="sticker-card mt-6 flex flex-wrap items-center gap-4 px-5 py-3">
      <span class="font-bold">The year so far</span>
      <div class="min-w-40 flex-1"><BucketBar :percent="yearPct" tone="lake" :label="`The year so far, ${yearPct}% gone`" /></div>
      <span class="text-sm">{{ shortDate(today) }} · {{ yearPct }}% of {{ year }} is gone. This is the pace line on every bar.</span>
    </div>

    <div class="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <BucketCard v-for="b in active" :key="b.id" :bucket="b" :today="today" :other-cents="data?.otherCents" />
    </div>

    <div class="mt-8 grid items-start gap-6 lg:grid-cols-2">
      <section v-if="data" class="sticker-card p-6">
        <h2 class="flex items-center gap-2 text-2xl"><img src="/mascot.png" alt="" class="size-10">Needs a look</h2>
        <p v-if="!attention.length" class="mt-4 text-moss">Nothing needs attention. All quiet in the burrow.</p>
        <ul class="mt-2 divide-y-2 divide-sage-deep">
          <li v-for="a in attention" :key="a.key" class="flex items-center gap-3 py-3">
            <span class="grid size-12 shrink-0 place-items-center rounded-xl border-2 border-pine" :class="a.tone"><UIcon :name="a.icon" class="size-6" /></span>
            <div class="min-w-0 flex-1"><p class="font-extrabold">{{ a.title }}</p><p class="text-sm text-moss">{{ a.detail }}</p></div>
            <UButton :to="a.to" variant="outline" size="lg">{{ a.action }}</UButton>
          </li>
        </ul>
      </section>

      <section v-if="ent" class="sticker-card p-6">
        <div class="flex items-baseline justify-between"><h2 class="text-2xl">Latest entries</h2><NuxtLink to="/entries" class="font-extrabold underline">See all</NuxtLink></div>
        <p v-if="!recent.length" class="mt-4 text-moss">No entries yet.</p>
        <ul class="mt-2 divide-y-2 divide-sage-deep">
          <li v-for="e in recent" :key="e.id" class="flex items-center gap-4 py-3">
            <span class="w-14 text-sm text-moss">{{ shortDate(e.occurredOn) }}</span>
            <div class="min-w-0 flex-1"><p class="truncate font-extrabold">{{ e.merchant || '—' }}</p><p class="text-sm text-moss">{{ bucketOf(e.bucketId)?.name }}<template v-if="e.subcategoryId"> › {{ subName(e.subcategoryId) }}</template></p></div>
            <span class="num text-xl">{{ signedAmount(e.type, e.amountCents) }}</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
