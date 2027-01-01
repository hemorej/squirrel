<script setup lang="ts">
definePageMeta({ layout: 'desktop' })
import { parseBudgetDollars } from '#shared/utils/entryInput'
import { NO_BUDGET, savingsState, spendState } from '#shared/utils/status'
import { elapsedPercent } from '#shared/utils/alerts'
import { alertKindLabel, alertKindsFor, type AlertKind } from '#shared/utils/alertRules'

const { data: budgetData, refresh, error: loadError } = await useFetch('/api/buckets')
const data = useLastLoaded(budgetData)
type Budget = NonNullable<typeof data.value>['buckets'][number]

const message = ref('')
const amounts = reactive<Record<number, string>>({})
const subForms = reactive<Record<number, { name: string, description: string }>>({})
const alertForms = reactive<Record<number, { kind: AlertKind, percent: string }>>({})
const created = reactive({ name: '', description: '', kind: 'spend' as 'spend' | 'savings', period: 'yearly' as 'monthly' | 'yearly', amount: '' })

// The saved amounts as last loaded, to tell an unsaved edit from an untouched field.
const loadedAmounts: Record<number, string> = {}
const dollars = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2))
watch(data, (d) => {
  for (const b of d?.buckets ?? []) {
    const saved = dollars(b.amountCents)
    if (amounts[b.id] === loadedAmounts[b.id]) amounts[b.id] = saved
    loadedAmounts[b.id] = saved
    subForms[b.id] ??= { name: '', description: '' }
    alertForms[b.id] ??= { kind: alertKindsFor(b.kind)[0]!, percent: '' }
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

const addBudget = () => attempt(async () => {
  const amountCents = parseBudgetDollars(created.amount)
  if (amountCents === null) return 'Enter an amount such as 3100 or 19.99.'
  await call('/api/buckets', 'POST', {
    name: created.name, description: created.description || null, kind: created.kind,
    period: created.kind === 'savings' ? 'yearly' : created.period, amountCents,
  })
  Object.assign(created, { name: '', description: '', amount: '' })
  return 'Budget added.'
})

const saveAmount = (b: Budget) => attempt(async () => {
  const amountCents = parseBudgetDollars(amounts[b.id]!)
  if (amountCents === null) return 'Enter an amount such as 3100 or 19.99.'
  const { effectiveFrom } = await call(`/api/buckets/${b.id}/allocation`, 'PUT', { amountCents }) as { effectiveFrom: string }
  amounts[b.id] = dollars(amountCents)
  return `${b.name} is ${formatCents(amountCents)} from ${effectiveFrom}.`
})

const rename = (b: Budget) => attempt(async () => {
  const name = prompt('New name', b.name)?.trim()
  if (name && name !== b.name) await call(`/api/buckets/${b.id}`, 'PATCH', { name })
})
const describe = (b: Budget) => attempt(async () => {
  const description = prompt('Describe what belongs here (Claude reads this)', b.description ?? '')
  if (description !== null) await call(`/api/buckets/${b.id}`, 'PATCH', { description: description.trim() || null })
})
const archive = (b: Budget, archived: boolean) => attempt(async () => {
  if (archived && !confirm(`Archive ${b.name}? Its entries stay, but new messages will not go to it.`)) return
  await call(`/api/buckets/${b.id}`, 'PATCH', { archived })
})

const addSub = (b: Budget) => attempt(async () => {
  const form = subForms[b.id]!
  const { uncategorized } = await call(`/api/buckets/${b.id}/subcategories`, 'POST', { name: form.name, description: form.description || null }) as { uncategorized: number }
  Object.assign(form, { name: '', description: '' })
  const waiting = uncategorized === 1 ? 'one entry' : `${uncategorized} entries`
  if (!uncategorized || !confirm(`Subcategory added. Re-categorize ${waiting} in ${b.name} without a subcategory?`)) return 'Subcategory added.'
  await refresh() // show the new subcategory while Claude works
  message.value = 'Re-categorizing…'
  const { checked, updated } = await call(`/api/buckets/${b.id}/recategorize`, 'POST', {}) as { checked: number, updated: number }
  const rest = uncategorized > checked ? ` Only the newest ${checked} were checked.` : ''
  return `Re-categorized ${updated} of ${checked} ${checked === 1 ? 'entry' : 'entries'}.${rest}`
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

const addAlert = (b: Budget) => attempt(async () => {
  const form = alertForms[b.id]!
  const percent = Number(form.percent)
  if (!Number.isInteger(percent)) return 'Enter a whole number, such as 75.'
  await call(`/api/buckets/${b.id}/alerts`, 'POST', { kind: form.kind, percent })
  form.percent = ''
  return 'Alert added.'
})
const changeAlert = (id: number, percent: string) => attempt(async () => {
  const value = Number(percent)
  if (!Number.isInteger(value)) return 'Enter a whole number, such as 75.'
  await call(`/api/alert-rules/${id}`, 'PATCH', { percent: value })
  return 'Alert updated.'
})
const toggleAlert = (id: number, enabled: boolean) => attempt(() => call(`/api/alert-rules/${id}`, 'PATCH', { enabled }).then(() => undefined))
const removeAlert = (id: number) => attempt(async () => {
  if (!confirm('Delete this alert?')) return
  await $fetch(`/api/alert-rules/${id}`, { method: 'DELETE' })
})

// The built-in Other budget always comes after the custom ones.
const active = computed(() => (data.value?.buckets.filter(b => !b.archived) ?? []).sort((a, b) => Number(a.isFallback) - Number(b.isFallback)))
const archivedBudgets = computed(() => data.value?.buckets.filter(b => b.archived) ?? [])

// What a closed box shows.
function summary(b: Budget) {
  if (b.spend) return { cents: b.spend.spentCents, text: `of ${formatCents(b.spend.availableCents)} used`, percent: b.spend.percent, status: spendState(b.spend.percent, b.spend.spentCents, b.spend.availableCents) }
  if (b.savings) {
    const { progressCents, targetCents, percent } = b.savings
    return { cents: progressCents, text: `of ${formatCents(targetCents)} saved this year`, percent, status: savingsState(progressCents, targetCents, elapsedPercent('yearly', data.value!.today)) }
  }
  return { cents: data.value?.otherCents ?? 0, text: 'spent this year', percent: null, status: NO_BUDGET }
}

// A link to a budget or a subcategory opens its box.
const route = useRoute()
async function reveal() {
  const target = route.hash ? document.getElementById(route.hash.slice(1)) : null
  const box = target?.closest('details')
  if (!box) return
  box.open = true
  await nextTick()
  target!.scrollIntoView()
}
onMounted(reveal)
watch(() => route.hash, reveal)
</script>

<template>
  <div>
    <h1 class="text-4xl">Budgets</h1>
    <p class="text-moss">Budgets, goals and the labels inside them.</p>
    <p class="sticky top-0 z-10 mt-2 min-h-6 bg-default font-bold empty:static" aria-live="polite">{{ message }}</p>
    <p v-if="loadError" class="flex items-center gap-1 font-bold text-tomato-text"><UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Could not load budgets.</p>

    <!-- v-memo: typing in one field must not redraw every section. List here all the state a section reads;
         `message` is included so that a refused change puts the saved value back in its field. -->
    <details
      v-for="b in active" :id="`budget-${b.id}`" :key="b.id" class="group sticker-card mt-4"
      v-memo="[b, message, amounts[b.id], ...Object.values(subForms[b.id]!), ...Object.values(alertForms[b.id]!)]"
    >
      <summary class="cursor-pointer list-none rounded-2xl px-6 py-4 sm:px-8 [&::-webkit-details-marker]:hidden">
        <div v-for="x in [summary(b)]" :key="b.id" class="grid gap-2">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <!-- A shared minimum width lines up the pills' right edges from box to box. -->
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 sm:min-w-92">
              <h2 class="text-2xl">{{ b.name }}</h2>
              <StatusChip v-if="!b.isFallback" :status="x.status" class="sm:ml-auto" />
            </div>
            <p class="ml-auto"><span class="num text-2xl">{{ formatCents(x.cents) }}</span> <span class="text-moss">{{ x.text }}</span></p>
            <UIcon name="i-heroicons-chevron-down" class="size-5 shrink-0 group-open:rotate-180" />
          </div>
          <BudgetBar v-if="!b.isFallback" :percent="x.percent" :overspent="x.status.overspent" :tone="x.status.tone" :label="`${b.name}, ${x.percent ?? 0}% used, ${x.status.label}`" />
        </div>
      </summary>

      <div class="px-6 pb-6 sm:px-8 sm:pb-8">
        <p v-if="b.description" class="text-moss">{{ b.description }}</p>

        <p v-if="b.isFallback" class="mt-4">Anything that fits no other budget lands here. It has no amount and no alerts.</p>
        <template v-else>
          <div class="mt-5 grid gap-2 border-t-2 border-sage-deep pt-5">
            <p v-if="b.spend" class="text-sm text-moss">{{ b.period === 'monthly' ? 'Unspent or overspent money carries forward within the year.' : 'Resets Jan 1, nothing carries over.' }}</p>
            <p v-if="b.savings">{{ formatCents(b.savings.totalCents) }} saved in total</p>
            <form class="mt-3 flex flex-wrap items-end gap-3" @submit.prevent="saveAmount(b)">
              <label class="grid gap-1">{{ b.kind === 'savings' ? 'Yearly target' : `${b.period === 'yearly' ? 'Yearly' : 'Monthly'} budget` }} ($)
                <input v-model="amounts[b.id]" :name="`amount-${b.id}`" class="field block w-36">
              </label>
              <UButton type="submit" size="lg">{{ b.kind === 'savings' ? 'Update target' : 'Update budget' }}</UButton>
            </form>
            <p class="text-sm text-moss">A new amount applies from this {{ b.period === 'yearly' ? 'year' : 'month' }} on. Earlier {{ b.period === 'yearly' ? 'years' : 'months' }} keep theirs.</p>
          </div>
        </template>

        <div v-if="!b.isFallback" class="mt-6 border-t-2 border-sage-deep pt-5">
          <h3 class="font-display text-lg">Subcategories <span class="font-sans text-sm text-moss">(labels only, no budgets)</span></h3>
          <p v-if="!b.subcategories.length" class="mt-2 text-sm text-moss">No subcategories yet.</p>
          <ul class="mt-2 divide-y-2 divide-sage-deep">
            <li v-for="s in b.subcategories" :id="`subcategory-${s.id}`" :key="s.id" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5" :class="{ 'opacity-50': s.archived }">
              <div class="min-w-0">
                <span class="font-extrabold">{{ s.name }}</span><span v-if="s.archived" class="text-sm text-moss"> (archived)</span>
                <span v-if="s.description" class="block text-sm text-moss">{{ s.description }}</span>
              </div>
              <div class="flex shrink-0 gap-1">
                <UButton variant="ghost" color="neutral" size="sm" @click="renameSub(s.id, s.name)">Rename</UButton>
                <UButton variant="ghost" color="neutral" size="sm" @click="describeSub(s.id, s.description)">Describe</UButton>
                <UButton variant="ghost" color="neutral" size="sm" @click="archiveSub(s.id, !s.archived)">{{ s.archived ? 'Restore' : 'Archive' }}</UButton>
              </div>
            </li>
          </ul>
          <form class="mt-4 flex flex-wrap items-center gap-3" @submit.prevent="addSub(b)">
            <input v-model="subForms[b.id]!.name" :name="`sub-name-${b.id}`" placeholder="New subcategory" required maxlength="60" class="field">
            <input v-model="subForms[b.id]!.description" placeholder="What belongs here (optional)" maxlength="300" class="field min-w-0 flex-1 sm:max-w-xs">
            <UButton type="submit" size="lg">Add</UButton>
          </form>
        </div>

        <div v-if="!b.isFallback" class="mt-6 border-t-2 border-sage-deep pt-5">
          <h3 class="font-display text-lg">Alerts <span class="font-sans text-sm text-moss">(each is sent once per {{ b.period === 'monthly' ? 'month' : 'year' }})</span></h3>
          <p v-if="!b.alerts.length" class="mt-2 text-sm text-moss">No alerts. Add one below.</p>
          <ul class="mt-2 divide-y-2 divide-sage-deep">
            <li v-for="a in b.alerts" :key="a.id" class="flex flex-wrap items-center gap-3 py-2.5" :class="{ 'opacity-60': !a.enabled }">
              <span class="w-28 font-extrabold">{{ alertKindLabel[a.kind].label }}</span>
              <input :value="a.percent" :name="`alert-${a.id}`" inputmode="numeric" :aria-label="`${alertKindLabel[a.kind].label} percent`" class="field w-20" @change="changeAlert(a.id, ($event.target as HTMLInputElement).value)">
              <span>%</span>
              <div class="ml-auto flex gap-1">
                <UButton variant="ghost" color="neutral" size="sm" @click="toggleAlert(a.id, !a.enabled)">{{ a.enabled ? 'Turn off' : 'Turn on' }}</UButton>
                <UButton variant="ghost" size="sm" color="error" @click="removeAlert(a.id)">Delete</UButton>
              </div>
            </li>
          </ul>
          <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="addAlert(b)">
            <label class="grid gap-1">Type
              <select v-model="alertForms[b.id]!.kind" :name="`alert-kind-${b.id}`" class="field block">
                <option v-for="k in alertKindsFor(b.kind)" :key="k" :value="k">{{ alertKindLabel[k].label }}</option>
              </select>
            </label>
            <label class="grid gap-1">Percent <input v-model="alertForms[b.id]!.percent" :name="`alert-percent-${b.id}`" inputmode="numeric" required class="field block w-24"></label>
            <UButton type="submit" size="lg">Add alert</UButton>
          </form>
          <p class="mt-2 text-sm text-moss">{{ alertKindLabel[alertForms[b.id]!.kind].label }}: {{ alertKindLabel[alertForms[b.id]!.kind].hint }}.</p>
        </div>

        <div class="mt-6 flex gap-1 border-t-2 border-sage-deep pt-4">
          <template v-if="!b.isFallback">
            <UButton variant="ghost" color="neutral" size="sm" @click="rename(b)">Rename</UButton>
            <UButton variant="ghost" size="sm" color="error" @click="archive(b, true)">Archive</UButton>
          </template>
          <UButton variant="ghost" color="neutral" size="sm" @click="describe(b)">Describe</UButton>
        </div>
      </div>
    </details>

    <form class="mt-8 grid gap-3 sticker-card p-6 sm:grid-cols-2" @submit.prevent="addBudget">
      <h2 class="text-2xl sm:col-span-2">Add a budget</h2>
      <label>Name <input v-model="created.name" name="new-name" required maxlength="60" class="field w-full"></label>
      <label>Amount ($) <input v-model="created.amount" name="new-amount" required class="field w-full"></label>
      <label>Kind
        <select v-model="created.kind" name="new-kind" class="field w-full">
          <option value="spend">Spending budget</option>
          <option value="savings">Savings target</option>
        </select>
      </label>
      <label>Period
        <select v-model="created.period" name="new-period" :disabled="created.kind === 'savings'" class="field w-full">
          <option value="yearly">Yearly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      <label class="sm:col-span-2">What belongs here (Claude reads this)
        <input v-model="created.description" maxlength="300" class="field w-full">
      </label>
      <div><UButton type="submit">Add budget</UButton></div>
    </form>

    <template v-if="archivedBudgets.length">
      <h2 class="mt-8 text-2xl">Archived</h2>
      <ul>
        <li v-for="b in archivedBudgets" :key="b.id">
          {{ b.name }} <UButton variant="ghost" size="xs" @click="archive(b, false)">Restore</UButton>
        </li>
      </ul>
    </template>
  </div>
</template>
