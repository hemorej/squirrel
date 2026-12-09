<script setup lang="ts">
import { typesFor, parseDollars } from '#shared/utils/entryInput'

const year = ref(new Date().getFullYear())
const bucketId = ref(0)
const query = computed(() => ({ year: year.value, bucketId: bucketId.value || undefined }))
const { data, refresh, error: loadError } = await useFetch('/api/entries', { query })
const { data: rules, refresh: refreshRules } = await useFetch('/api/merchant-rules')

type Entry = NonNullable<typeof data.value>['entries'][number]
const editing = ref<null | {
  id: number, bucketId: number, subcategoryId: number | null, type: Entry['type'], amount: string,
  occurredOn: string, merchant: string, note: string, remember: boolean
}>(null)
const message = ref('')

const bucketOf = (id: number) => data.value?.buckets.find(b => b.id === id)
const subName = (id: number | null) => data.value?.subcategories.find(s => s.id === id)?.name
const subsOf = (id: number) => data.value?.subcategories.filter(s => s.bucketId === id) ?? []

function edit(e: Entry) {
  message.value = ''
  editing.value = {
    id: e.id, bucketId: e.bucketId, subcategoryId: e.subcategoryId, type: e.type, amount: (e.amountCents / 100).toFixed(2),
    occurredOn: e.occurredOn, merchant: e.merchant ?? '', note: e.note ?? '', remember: true,
  }
}

function bucketChanged() {
  const form = editing.value!
  form.subcategoryId = null
  const types: readonly string[] = typesFor(bucketOf(form.bucketId)!.kind)
  if (!types.includes(form.type)) form.type = types[0] as Entry['type']
}

async function attempt(action: () => Promise<void>) {
  message.value = ''
  try {
    await action()
  }
  catch (e: any) {
    message.value = e?.data?.statusMessage || 'That did not work. Try again.'
  }
}

const save = () => attempt(async () => {
  const { id, amount, ...form } = editing.value!
  const amountCents = parseDollars(amount)
  if (!amountCents) {
    message.value = 'Enter an amount such as 20 or 19.99.'
    return
  }
  const { remembered } = await $fetch<{ remembered: boolean }>(`/api/entries/${id}`, { method: 'PATCH', body: { ...form, amountCents } })
  editing.value = null
  message.value = remembered ? `Saved, and remembered for ${form.merchant}.` : 'Saved.'
  await Promise.all([refresh(), refreshRules()])
})

const remove = (e: Entry) => attempt(async () => {
  if (!confirm(`Delete ${formatCents(e.amountCents)} on ${e.occurredOn}?`)) return
  await $fetch(`/api/entries/${e.id}`, { method: 'DELETE' })
  if (editing.value?.id === e.id) editing.value = null
  await refresh()
})

const forget = (merchantKey: string) => attempt(async () => {
  await $fetch('/api/merchant-rules', { method: 'DELETE', query: { merchantKey } })
  await refreshRules()
})
</script>

<template>
  <main class="mx-auto max-w-5xl p-6">
    <header class="flex items-center gap-3">
      <SquirrelMascot pose="ready" :size="44" />
      <h1 class="text-3xl">Entries</h1>
    </header>
    <nav class="mt-2 flex gap-4 font-extrabold"><NuxtLink to="/" class="underline">Add an entry</NuxtLink><NuxtLink to="/buckets" class="underline">Buckets</NuxtLink></nav>

    <div class="mt-4 flex gap-4">
      <label>Year <input v-model.number="year" type="number" class="field w-24"></label>
      <label>Bucket
        <select v-model.number="bucketId" class="field">
          <option :value="0">All</option>
          <option v-for="b in data?.buckets" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </label>
    </div>

    <p class="mt-2" aria-live="polite">{{ message }}</p>
    <p v-if="loadError" class="font-bold text-tomato-800">Could not load entries.</p>

    <form v-if="editing" class="sticker-card mt-4 grid gap-2 p-4 sm:grid-cols-2" @submit.prevent="save">
      <label>Date <input v-model="editing.occurredOn" type="date" required class="field w-full"></label>
      <label>Amount <input v-model="editing.amount" name="amount" required class="field w-full"></label>
      <label>Bucket
        <select v-model.number="editing.bucketId" name="bucket" class="field w-full" @change="bucketChanged">
          <option v-for="b in data?.buckets" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </label>
      <label>Subcategory
        <select v-model="editing.subcategoryId" name="subcategory" class="field w-full">
          <option :value="null">None</option>
          <option v-for="s in subsOf(editing.bucketId)" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <label>Type
        <select v-model="editing.type" class="field w-full">
          <option v-for="t in typesFor(bucketOf(editing.bucketId)?.kind ?? 'spend')" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <label>Merchant <input v-model="editing.merchant" maxlength="200" class="field w-full"></label>
      <label class="sm:col-span-2">Note <input v-model="editing.note" maxlength="200" class="field w-full"></label>
      <label class="sm:col-span-2">
        <input v-model="editing.remember" type="checkbox"> Remember for this merchant (applies when you change the bucket or subcategory)
      </label>
      <div class="flex gap-2">
        <UButton type="submit">Save</UButton>
        <UButton variant="ghost" @click="editing = null">Cancel</UButton>
      </div>
    </form>

    <table class="sticker-card mt-4 w-full overflow-hidden text-left">
      <thead class="bg-oat text-xs font-extrabold uppercase tracking-wide text-muted">
        <tr><th>Date</th><th>Merchant</th><th>Bucket</th><th>Type</th><th>Note</th><th class="text-right">Amount</th><th /></tr>
      </thead>
      <tbody>
        <tr v-for="e in data?.entries" :key="e.id" class="border-t-2 border-pine-200 hover:bg-sage-deep">
          <td>{{ e.occurredOn }}</td>
          <td>{{ e.merchant }}</td>
          <td>{{ bucketOf(e.bucketId)?.name }}<template v-if="e.subcategoryId"> / {{ subName(e.subcategoryId) }}</template></td>
          <td>{{ e.type }}</td>
          <td>{{ e.note }}</td>
          <td class="text-right">{{ formatCents(e.amountCents) }}</td>
          <td class="text-right">
            <UButton variant="ghost" size="xs" @click="edit(e)">Edit</UButton>
            <UButton variant="ghost" size="xs" color="error" @click="remove(e)">Delete</UButton>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!data?.entries.length" class="mt-2">No entries.</p>

    <h2 class="mt-8 text-xl">Remembered merchants</h2>
    <p v-if="!rules?.length">None yet.</p>
    <ul>
      <li v-for="r in rules" :key="r.merchantKey">
        {{ r.merchantKey }} → {{ r.bucket }}<template v-if="r.subcategory"> / {{ r.subcategory }}</template>
        <UButton variant="ghost" size="xs" @click="forget(r.merchantKey)">Forget</UButton>
      </li>
    </ul>
  </main>
</template>
