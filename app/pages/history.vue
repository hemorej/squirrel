<script setup lang="ts">
// Plain on purpose: the visual design is being done separately.
const year = ref(new Date().getFullYear())
const { data, error: loadError } = await useFetch('/api/history', { query: { year } })
type Bucket = NonNullable<typeof data.value>['buckets'][number]

const W = 600
const H = 180
const PAD = 8
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Solid line: what was spent (or saved). Dashed line: where an even pace would be.
function lines(b: Bucket) {
  const top = Math.max(1, ...b.months.map(m => Math.max(m.cumulativeCents ?? 0, m.paceCents)))
  const x = (i: number) => PAD + i * (W - 2 * PAD) / 11
  const y = (cents: number) => H - PAD - Math.max(0, cents) / top * (H - 2 * PAD)
  const path = (pick: (m: Bucket['months'][number]) => number | null) =>
    b.months.flatMap((m, i) => (pick(m) === null ? [] : [`${x(i).toFixed(1)},${y(pick(m)!).toFixed(1)}`])).join(' ')
  return { spent: path(m => m.cumulativeCents), pace: path(m => m.paceCents) }
}
const verb = (b: Bucket) => (b.kind === 'savings' ? 'saved' : 'spent')
</script>

<template>
  <main class="mx-auto max-w-4xl p-6">
    <h1 class="text-2xl font-semibold">History</h1>
    <nav class="flex gap-4"><NuxtLink to="/" class="underline">Add an entry</NuxtLink><NuxtLink to="/entries" class="underline">Entries</NuxtLink></nav>
    <label class="mt-4 block">Year <input v-model.number="year" type="number" class="w-24 border p-1"></label>
    <p v-if="loadError" class="text-error">Could not load history.</p>
    <p v-else-if="!data?.buckets.length" class="mt-4">No buckets with a budget yet.</p>

    <section v-for="b in data?.buckets" :key="b.id" class="mt-8">
      <h2 class="text-xl font-semibold">{{ b.name }}</h2>
      <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${b.name}: cumulative ${verb(b)} by month in ${year}, against an even pace`" class="mt-2 w-full border">
        <polyline :points="lines(b).pace" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.5" />
        <polyline :points="lines(b).spent" fill="none" stroke="currentColor" stroke-width="2.5" />
      </svg>
      <p class="text-sm">Solid: {{ verb(b) }} so far. Dashed: an even pace.</p>
      <table class="mt-2 w-full text-left">
        <thead><tr><th>Month</th><th class="text-right">Net {{ verb(b) }}</th><th class="text-right">Total {{ verb(b) }}</th><th class="text-right">Even pace</th></tr></thead>
        <tbody>
          <tr v-for="m in b.months" :key="m.month" class="border-t">
            <td>{{ MONTHS[m.month - 1] }}</td>
            <td class="text-right">{{ m.cumulativeCents === null ? '' : formatCents(m.netCents) }}</td>
            <td class="text-right">{{ m.cumulativeCents === null ? '' : formatCents(m.cumulativeCents) }}</td>
            <td class="text-right">{{ formatCents(m.paceCents) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
</template>
