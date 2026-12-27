<script setup lang="ts">
definePageMeta({ layout: 'desktop' })
const { year, changeYear } = useYear()
const [{ data: ent, error: entryError }, { data: bk, error: budgetError }] = await Promise.all([useFetch('/api/entries', { query: { year } }), useFetch('/api/buckets')])
const asTable = ref(false)

const SERIES = ['var(--color-chart-cycling)', 'var(--color-chart-photography)']
const signed = (t: string, c: number) => (t === 'refund' || t === 'withdrawal' ? -c : c)

// Net spending per subcategory, one chart per spend budget
const charts = computed(() => (bk.value?.buckets ?? []).filter(b => b.kind === 'spend' && !b.isFallback && !b.archived).map((b, i) => {
  const subs = (ent.value?.subcategories ?? []).filter(s => s.bucketId === b.id)
  const items = subs.map(s => ({
    name: s.name,
    cents: (ent.value?.entries ?? []).filter(e => e.subcategoryId === s.id).reduce((t, e) => t + signed(e.type, e.amountCents), 0),
  }))
  const loose = (ent.value?.entries ?? []).filter(e => e.bucketId === b.id && !e.subcategoryId).reduce((t, e) => t + signed(e.type, e.amountCents), 0)
  if (loose) items.push({ name: 'No subcategory', cents: loose })
  items.sort((a, c) => c.cents - a.cents)
  return { id: b.id, name: b.name, color: SERIES[i % SERIES.length]!, items, max: Math.max(1, ...items.map(x => x.cents)) }
}))

// The current period (month or year) per budget: amount vs used, saved vs target
const history = computed(() => (bk.value?.buckets ?? []).filter(b => !b.isFallback && !b.archived).map(b => b.spend
  ? { id: b.id, name: b.name, kind: 'Spend', used: b.spend.spentCents, goal: b.spend.availableCents, goalLabel: 'Available', total: null as number | null }
  : { id: b.id, name: b.name, kind: 'Savings', used: b.savings?.progressCents ?? 0, goal: b.savings?.targetCents ?? 0, goalLabel: 'Target', total: b.savings?.totalCents ?? 0 }))
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-4xl">Charts</h1><p class="text-moss">Where the money went, and how each year is going.</p></div>
      <div class="flex items-end gap-3">
        <label class="text-sm font-extrabold uppercase tracking-wide text-moss">Year <input :value="year" type="number" @change="changeYear" class="field mt-1 block w-24 text-base text-pine"></label>
        <UButton variant="outline" size="lg" :icon="asTable ? 'i-heroicons-chart-bar' : 'i-heroicons-table-cells'" @click="asTable = !asTable">{{ asTable ? 'Show as chart' : 'Show as table' }}</UButton>
      </div>
    </div>

    <p v-if="entryError || budgetError" class="mt-4 flex items-center gap-1 font-bold text-tomato-text" role="alert"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Could not load the charts. Reload to try again.</p>

    <div v-if="ent" class="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <section v-for="c in charts" :key="c.id" class="sticker-card p-6">
        <h2 class="text-2xl">{{ c.name }} by subcategory</h2>
        <p class="flex items-center gap-2 text-sm text-moss"><span class="inline-block size-3 rounded-sm border-2 border-pine" :style="{ background: c.color }" />Net spending in {{ year }}</p>
        <p v-if="!c.items.length" class="mt-4 text-moss">No subcategories yet.</p>
        <table v-else-if="asTable" class="striped mt-3 w-full text-left"><thead class="bg-oat text-xs uppercase text-moss"><tr><th>Subcategory</th><th class="text-right">Net</th></tr></thead>
          <tbody><tr v-for="i in c.items" :key="i.name" class="border-t-2 border-sage-deep"><td>{{ i.name }}</td><td class="num text-right">{{ formatCents(i.cents) }}</td></tr></tbody></table>
        <ul v-else class="mt-4 flex flex-col gap-3" :aria-label="`${c.name} net spending by subcategory`">
          <li v-for="i in c.items" :key="i.name" :title="`${i.name}: ${formatCents(i.cents)}`">
            <div class="flex justify-between text-sm"><span class="font-extrabold">{{ i.name }}</span><span class="num">{{ formatCents(i.cents) }}</span></div>
            <div class="mt-1 h-5 rounded-md border-2 border-pine bg-oat"><div class="h-full rounded-[4px]" :style="{ width: `${Math.max(0, i.cents) / c.max * 100}%`, background: c.color }" /></div>
          </li>
        </ul>
      </section>
    </div>

    <section v-if="bk" class="sticker-card mt-8 p-6">
      <h2 class="text-2xl">Year-by-year history</h2>
      <p class="text-sm text-moss">Budget against used, saved against target. Nothing carries across January 1.</p>
      <div class="mt-3 overflow-x-auto">
        <table class="striped w-full text-left">
          <thead class="bg-oat text-xs font-extrabold uppercase tracking-wide text-moss"><tr><th>Budget</th><th>Kind</th><th class="text-right">Amount / target</th><th class="text-right">Used / saved</th><th class="text-right">All-time saved</th></tr></thead>
          <tbody>
            <tr v-for="h in history" :key="h.id" class="border-t-2 border-sage-deep">
              <td class="font-extrabold">{{ h.name }}</td><td>{{ h.kind }}</td>
              <td class="num text-right">{{ formatCents(h.goal) }}</td><td class="num text-right">{{ formatCents(h.used) }}</td>
              <td class="num text-right">{{ h.total === null ? '—' : formatCents(h.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-2 text-sm text-moss">Budget and used figures are for {{ bk?.today.slice(0, 4) }}, the current year.</p>
    </section>
  </div>
</template>
