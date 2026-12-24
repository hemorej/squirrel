<script setup lang="ts">
definePageMeta({ layout: 'desktop' })
import { typesFor, parseDollars } from '#shared/utils/entryInput'

const { year, changeYear } = useYear()
const bucketId = ref(0)
const month = ref(0)
const typeFilter = ref('')
const search = ref('')
const query = computed(() => ({ year: year.value, bucketId: bucketId.value || undefined }))
const { data, refresh, error: loadError } = await useFetch('/api/entries', { query })

type Entry = NonNullable<typeof data.value>['entries'][number]
const editing = ref<null | {
  id: number, bucketId: number, subcategoryId: number | null, type: Entry['type'], amount: string,
  occurredOn: string, merchant: string, note: string, remember: boolean
}>(null)
const message = ref('')
const drawerOpen = computed({ get: () => !!editing.value, set: (v) => { if (!v) editing.value = null } })
const deleting = ref<Entry | null>(null)
const deleteOpen = computed({ get: () => !!deleting.value, set: (v) => { if (!v) deleting.value = null } })
const rows = computed(() => (data.value?.entries ?? []).filter(e =>
  (!month.value || Number(e.occurredOn.slice(5, 7)) === month.value)
  && (!typeFilter.value || e.type === typeFilter.value)
  && (!search.value || `${e.merchant ?? ''} ${e.note ?? ''}`.toLowerCase().includes(search.value.toLowerCase()))))
// A long year is shown in steps, so the table stays quick to draw.
const PAGE = 100
const shown = ref(PAGE)
watch([year, bucketId, month, typeFilter, search], () => { shown.value = PAGE })
const visible = computed(() => rows.value.slice(0, shown.value))
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const budgetOf = (id: number) => data.value?.buckets.find(b => b.id === id)
const subName = (id: number | null) => data.value?.subcategories.find(s => s.id === id)?.name
const subsOf = (id: number) => data.value?.subcategories.filter(s => s.bucketId === id) ?? []

function edit(e: Entry) {
  message.value = ''
  editing.value = {
    id: e.id, bucketId: e.bucketId, subcategoryId: e.subcategoryId, type: e.type, amount: (e.amountCents / 100).toFixed(2),
    occurredOn: e.occurredOn, merchant: e.merchant ?? '', note: e.note ?? '', remember: true,
  }
}

function budgetChanged() {
  const form = editing.value!
  form.subcategoryId = null
  const types: readonly string[] = typesFor(budgetOf(form.bucketId)!.kind)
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
  await refresh()
})

const remove = (e: Entry) => attempt(async () => {
  await $fetch(`/api/entries/${e.id}`, { method: 'DELETE' })
  if (editing.value?.id === e.id) editing.value = null
  deleting.value = null
  message.value = `Deleted ${formatCents(e.amountCents)}. ${budgetOf(e.bucketId)?.name} totals are updated.`
  await refresh()
})
</script>

<template>
  <div>
    <h1 class="text-4xl">Entries</h1>
    <p class="text-moss">Everything you have stashed. Click a row to edit it.</p>

    <div class="mt-6 flex flex-wrap items-end gap-3">
      <label class="text-sm font-extrabold uppercase tracking-wide text-moss">Year <input :value="year" type="number" @change="changeYear" class="field mt-1 block w-24 text-base normal-case text-pine"></label>
      <label class="text-sm font-extrabold uppercase tracking-wide text-moss">Month
        <select v-model.number="month" class="field mt-1 block text-base normal-case text-pine"><option :value="0">All</option><option v-for="(m, i) in MONTH_NAMES" :key="m" :value="i + 1">{{ m }}</option></select>
      </label>
      <label class="text-sm font-extrabold uppercase tracking-wide text-moss">Budget
        <select v-model.number="bucketId" class="field mt-1 block text-base normal-case text-pine"><option :value="0">All</option><option v-for="b in data?.buckets" :key="b.id" :value="b.id">{{ b.name }}</option></select>
      </label>
      <label class="text-sm font-extrabold uppercase tracking-wide text-moss">Type
        <select v-model="typeFilter" class="field mt-1 block text-base normal-case text-pine"><option value="">All</option><option v-for="(t, k) in typeLabel" :key="k" :value="k">{{ t.label }}</option></select>
      </label>
      <label class="flex-1 text-sm font-extrabold uppercase tracking-wide text-moss">Search <input v-model="search" type="search" placeholder="Merchant or note" class="field mt-1 block w-full text-base normal-case text-pine"></label>
    </div>

    <p class="mt-3 min-h-6 font-bold" aria-live="polite">{{ message }}</p>
    <p v-if="loadError" class="flex items-center gap-1 font-bold text-tomato-text"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Could not load entries.</p>

    <div class="sticker-card overflow-x-auto">
      <table class="striped w-full text-left">
        <thead class="bg-oat text-xs font-extrabold uppercase tracking-wide text-moss">
          <tr><th>Date</th><th>Merchant</th><th>Budget</th><th>Type</th><th class="text-right">Amount</th><th><span class="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          <!-- v-memo: typing in Search or opening a dialog must not redraw every row -->
          <tr v-for="e in visible" :key="e.id" v-memo="[e, editing?.id === e.id]" class="cursor-pointer border-t-2 border-sage-deep hover:bg-sage-deep" :class="{ 'bg-sage-deep': editing?.id === e.id }" @click="edit(e)">
            <td class="whitespace-nowrap">{{ shortDate(e.occurredOn) }}</td>
            <td><span class="font-extrabold">{{ e.merchant }}</span><span v-if="e.note" class="block text-sm text-moss">{{ e.note }}</span></td>
            <td>{{ budgetOf(e.bucketId)?.name }}<template v-if="e.subcategoryId"> › {{ subName(e.subcategoryId) }}</template></td>
            <td><span class="inline-flex items-center gap-1.5"><UIcon :name="typeLabel[e.type]!.icon" class="size-4" />{{ typeLabel[e.type]!.label }}</span></td>
            <td class="num text-right text-lg">{{ signedAmount(e.type, e.amountCents) }}</td>
            <td class="whitespace-nowrap text-right" @click.stop>
              <UButton variant="ghost" size="sm" icon="i-heroicons-pencil-square" aria-label="Edit" @click="edit(e)" />
              <UButton variant="ghost" size="sm" color="error" icon="i-heroicons-trash" aria-label="Delete" @click="deleting = e" />
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rows.length" class="p-6 text-moss">No entries match.</p>
      <div v-if="rows.length > shown" class="border-t-2 border-sage-deep p-4 text-center">
        <UButton variant="outline" size="lg" @click="shown += PAGE">Show more ({{ rows.length - shown }} left)</UButton>
      </div>
    </div>

    <USlideover v-model:open="drawerOpen" title="Edit entry" description="Change what was recorded." :ui="{ content: 'border-l-[2.5px] border-pine bg-white' }">
      <template #body>
        <form v-if="editing" id="edit-form" class="grid gap-3" @submit.prevent="save">
          <label class="font-extrabold">Amount <input v-model="editing.amount" name="amount" required class="field w-full"></label>
          <label class="font-extrabold">Merchant <input v-model="editing.merchant" maxlength="200" class="field w-full"></label>
          <label class="font-extrabold">Date <input v-model="editing.occurredOn" type="date" required class="field w-full"></label>
          <label class="font-extrabold">Budget
            <select v-model.number="editing.bucketId" name="budget" class="field w-full" @change="budgetChanged"><option v-for="b in data?.buckets" :key="b.id" :value="b.id">{{ b.name }}</option></select>
          </label>
          <label class="font-extrabold">Subcategory
            <select v-model="editing.subcategoryId" name="subcategory" class="field w-full"><option :value="null">None</option><option v-for="s in subsOf(editing.bucketId)" :key="s.id" :value="s.id">{{ s.name }}</option></select>
          </label>
          <label class="font-extrabold">Type
            <select v-model="editing.type" class="field w-full"><option v-for="t in typesFor(budgetOf(editing.bucketId)?.kind ?? 'spend')" :key="t" :value="t">{{ typeLabel[t]?.label ?? t }}</option></select>
          </label>
          <label class="font-extrabold">Note <input v-model="editing.note" maxlength="200" class="field w-full"></label>
          <label class="flex items-start gap-2 rounded-xl border-2 border-pine bg-oat p-3 font-bold">
            <input v-model="editing.remember" type="checkbox" class="mt-1 size-5 accent-[var(--color-pine)]"> Remember for this merchant <span class="block text-sm font-semibold text-moss">Applies when you change the budget or subcategory.</span>
          </label>
          <p v-if="message" class="font-bold text-tomato-text" role="alert">{{ message }}</p>
        </form>
      </template>
      <template #footer>
        <UButton type="submit" form="edit-form" size="xl">Save</UButton>
        <UButton variant="outline" size="xl" @click="editing = null">Cancel</UButton>
      </template>
    </USlideover>

    <UModal v-model:open="deleteOpen" title="Delete this entry?" :ui="{ content: 'rounded-[20px] border-[2.5px] border-pine bg-white' }">
      <template #body>
        <p v-if="deleting">This removes <strong>{{ formatCents(deleting.amountCents) }}</strong> at {{ deleting.merchant || 'no merchant' }} on {{ shortDate(deleting.occurredOn) }}. Totals for {{ budgetOf(deleting.bucketId)?.name }} update straight away.</p>
      </template>
      <template #footer>
        <UButton color="error" size="xl" icon="i-heroicons-trash" @click="deleting && remove(deleting)">Delete</UButton>
        <UButton variant="outline" size="xl" @click="deleting = null">Keep it</UButton>
      </template>
    </UModal>
  </div>
</template>
