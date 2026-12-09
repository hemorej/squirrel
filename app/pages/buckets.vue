<script setup lang="ts">
// Plain on purpose: the visual design is being done separately.
import { parseDollars } from '#shared/utils/entryInput'

const { data, refresh, error: loadError } = await useFetch('/api/buckets')
type Bucket = NonNullable<typeof data.value>['buckets'][number]

const message = ref('')
const amounts = reactive<Record<number, string>>({})
const subForms = reactive<Record<number, { name: string, description: string }>>({})
const savings = reactive<Record<number, { type: 'contribution' | 'withdrawal', amount: string, occurredOn: string }>>({})
const created = reactive({ name: '', description: '', kind: 'spend' as 'spend' | 'savings', period: 'yearly' as 'monthly' | 'yearly', amount: '' })

const dollars = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2))
watch(data, (d) => {
  for (const b of d?.buckets ?? []) {
    amounts[b.id] = dollars(b.amountCents)
    subForms[b.id] ??= { name: '', description: '' }
    savings[b.id] ??= { type: 'contribution', amount: '', occurredOn: d!.today }
  }
}, { immediate: true })

async function attempt(action: () => Promise<string | void>) {
  message.value = ''
  try {
    message.value = (await action()) || ''
    await refresh()
  }
  catch (e: any) {
    message.value = e?.data?.statusMessage || 'That did not work. Try again.'
  }
}
const call = (url: string, method: 'POST' | 'PATCH' | 'PUT', body: object) => $fetch(url, { method, body })
const cents = (text: string, allowZero = false) => (allowZero && /^[0\s.$]*$/.test(text) ? 0 : parseDollars(text))

const addBucket = () => attempt(async () => {
  const amountCents = cents(created.amount, true)
  if (amountCents === null) return 'Enter an amount such as 3100 or 19.99.'
  await call('/api/buckets', 'POST', {
    name: created.name, description: created.description || null, kind: created.kind,
    period: created.kind === 'savings' ? 'yearly' : created.period, amountCents,
  })
  Object.assign(created, { name: '', description: '', amount: '' })
  return 'Bucket added.'
})

const saveAmount = (b: Bucket) => attempt(async () => {
  const amountCents = cents(amounts[b.id]!, true)
  if (amountCents === null) return 'Enter an amount such as 3100 or 19.99.'
  const { effectiveFrom } = await call(`/api/buckets/${b.id}/allocation`, 'PUT', { amountCents }) as { effectiveFrom: string }
  return `${b.name} is ${formatCents(amountCents)} from ${effectiveFrom}.`
})

const rename = (b: Bucket) => attempt(async () => {
  const name = prompt('New name', b.name)?.trim()
  if (name && name !== b.name) await call(`/api/buckets/${b.id}`, 'PATCH', { name })
})
const describe = (b: Bucket) => attempt(async () => {
  const description = prompt('Describe what belongs here (Claude reads this)', b.description ?? '')
  if (description !== null) await call(`/api/buckets/${b.id}`, 'PATCH', { description: description.trim() || null })
})
const archive = (b: Bucket, archived: boolean) => attempt(async () => {
  if (archived && !confirm(`Archive ${b.name}? Its entries stay, but new messages will not go to it.`)) return
  await call(`/api/buckets/${b.id}`, 'PATCH', { archived })
})

const addSub = (b: Bucket) => attempt(async () => {
  const form = subForms[b.id]!
  await call(`/api/buckets/${b.id}/subcategories`, 'POST', { name: form.name, description: form.description || null })
  Object.assign(form, { name: '', description: '' })
})
const renameSub = (id: number, current: string) => attempt(async () => {
  const name = prompt('New name', current)?.trim()
  if (name && name !== current) await call(`/api/subcategories/${id}`, 'PATCH', { name })
})
const describeSub = (id: number, current: string | null) => attempt(async () => {
  const description = prompt('Describe what belongs here (Claude reads this)', current ?? '')
  if (description !== null) await call(`/api/subcategories/${id}`, 'PATCH', { description: description.trim() || null })
})
const archiveSub = (id: number, archived: boolean) => attempt(() => call(`/api/subcategories/${id}`, 'PATCH', { archived }).then(() => undefined))

const addSaving = (b: Bucket) => attempt(async () => {
  const form = savings[b.id]!
  const amountCents = parseDollars(form.amount)
  if (!amountCents) return 'Enter an amount such as 150 or 19.99.'
  await call('/api/entries', 'POST', {
    bucketId: b.id, subcategoryId: null, type: form.type, amountCents, occurredOn: form.occurredOn, merchant: null, note: null,
  })
  form.amount = ''
  return form.type === 'contribution' ? 'Contribution added.' : 'Withdrawal recorded.'
})

const active = computed(() => data.value?.buckets.filter(b => !b.archived) ?? [])
const archivedBuckets = computed(() => data.value?.buckets.filter(b => b.archived) ?? [])
</script>

<template>
  <main class="mx-auto max-w-4xl p-6">
    <h1 class="text-2xl font-semibold">Buckets</h1>
    <nav class="flex gap-4"><NuxtLink to="/" class="underline">Add an entry</NuxtLink><NuxtLink to="/entries" class="underline">Entries</NuxtLink></nav>
    <p class="mt-2" aria-live="polite">{{ message }}</p>
    <p v-if="loadError" class="text-error">Could not load buckets.</p>

    <section v-for="b in active" :key="b.id" class="mt-6 border p-4">
      <h2 class="text-xl font-semibold">{{ b.name }}</h2>
      <p v-if="b.description">{{ b.description }}</p>

      <p v-if="b.isFallback">Anything that fits no other bucket lands here. It has no budget and no alerts.</p>
      <template v-else>
        <p v-if="b.spend">
          {{ b.period }} budget · {{ formatCents(b.spend.spentCents) }} of {{ formatCents(b.spend.availableCents) }} used
          <template v-if="b.spend.percent !== null">({{ b.spend.percent }}%)</template><template v-else>(overspent)</template>
        </p>
        <p v-if="b.savings">
          yearly target · {{ formatCents(b.savings.progressCents) }} of {{ formatCents(b.savings.targetCents) }}
          <template v-if="b.savings.percent !== null">({{ b.savings.percent }}%)</template>
          · {{ formatCents(b.savings.totalCents) }} saved in total
        </p>
        <form class="mt-2 flex items-end gap-2" @submit.prevent="saveAmount(b)">
          <label>{{ b.kind === 'savings' ? 'Yearly target' : `${b.period === 'yearly' ? 'Yearly' : 'Monthly'} budget` }} ($)
            <input v-model="amounts[b.id]" :name="`amount-${b.id}`" class="block w-32 border p-1">
          </label>
          <UButton type="submit" size="sm">Save from this {{ b.period === 'yearly' ? 'year' : 'month' }}</UButton>
        </form>
      </template>

      <div v-if="b.kind === 'savings'" class="mt-3">
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="addSaving(b)">
          <select v-model="savings[b.id]!.type" class="border p-1">
            <option value="contribution">Add to savings</option>
            <option value="withdrawal">Withdraw</option>
          </select>
          <label>Amount <input v-model="savings[b.id]!.amount" :name="`saving-${b.id}`" class="block w-28 border p-1"></label>
          <label>Date <input v-model="savings[b.id]!.occurredOn" type="date" required class="block border p-1"></label>
          <UButton type="submit" size="sm">Record</UButton>
        </form>
      </div>

      <div v-if="!b.isFallback" class="mt-3">
        <h3 class="font-semibold">Subcategories</h3>
        <ul>
          <li v-for="s in b.subcategories" :key="s.id" :class="{ 'opacity-50': s.archived }">
            {{ s.name }}<template v-if="s.description"> — {{ s.description }}</template><template v-if="s.archived"> (archived)</template>
            <UButton variant="ghost" size="xs" @click="renameSub(s.id, s.name)">Rename</UButton>
            <UButton variant="ghost" size="xs" @click="describeSub(s.id, s.description)">Describe</UButton>
            <UButton variant="ghost" size="xs" @click="archiveSub(s.id, !s.archived)">{{ s.archived ? 'Restore' : 'Archive' }}</UButton>
          </li>
        </ul>
        <form class="mt-1 flex flex-wrap gap-2" @submit.prevent="addSub(b)">
          <input v-model="subForms[b.id]!.name" :name="`sub-name-${b.id}`" placeholder="New subcategory" required maxlength="60" class="border p-1">
          <input v-model="subForms[b.id]!.description" placeholder="What belongs here (optional)" maxlength="300" class="w-64 border p-1">
          <UButton type="submit" size="sm">Add</UButton>
        </form>
      </div>

      <div class="mt-3 flex gap-2">
        <template v-if="!b.isFallback">
          <UButton variant="ghost" size="xs" @click="rename(b)">Rename</UButton>
          <UButton variant="ghost" size="xs" color="error" @click="archive(b, true)">Archive</UButton>
        </template>
        <UButton variant="ghost" size="xs" @click="describe(b)">Describe</UButton>
      </div>
    </section>

    <form class="mt-8 grid gap-2 border p-4 sm:grid-cols-2" @submit.prevent="addBucket">
      <h2 class="text-xl font-semibold sm:col-span-2">Add a bucket</h2>
      <label>Name <input v-model="created.name" name="new-name" required maxlength="60" class="w-full border p-1"></label>
      <label>Amount ($) <input v-model="created.amount" name="new-amount" required class="w-full border p-1"></label>
      <label>Kind
        <select v-model="created.kind" name="new-kind" class="w-full border p-1">
          <option value="spend">Spending budget</option>
          <option value="savings">Savings target</option>
        </select>
      </label>
      <label>Period
        <select v-model="created.period" name="new-period" :disabled="created.kind === 'savings'" class="w-full border p-1">
          <option value="yearly">Yearly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      <label class="sm:col-span-2">What belongs here (Claude reads this)
        <input v-model="created.description" maxlength="300" class="w-full border p-1">
      </label>
      <div><UButton type="submit">Add bucket</UButton></div>
    </form>

    <template v-if="archivedBuckets.length">
      <h2 class="mt-8 text-xl font-semibold">Archived</h2>
      <ul>
        <li v-for="b in archivedBuckets" :key="b.id">
          {{ b.name }} <UButton variant="ghost" size="xs" @click="archive(b, false)">Restore</UButton>
        </li>
      </ul>
    </template>
  </main>
</template>
