<script setup lang="ts">
definePageMeta({ layout: 'desktop' })
const { data: rules, refresh } = await useFetch('/api/merchant-rules')
const search = ref('')
const shown = computed(() => (rules.value ?? []).filter(r => r.merchantKey.includes(search.value.toLowerCase().trim())))
const toast = useToast()

async function forget(r: NonNullable<typeof rules.value>[number]) {
  await $fetch('/api/merchant-rules', { method: 'DELETE', query: { merchantKey: r.merchantKey } })
  toast.add({ title: `Forgot ${r.merchantKey}`, description: 'Later entries are sorted by the usual rules.', icon: 'i-heroicons-bookmark-slash' })
  await refresh()
}
</script>

<template>
  <div>
    <h1 class="text-4xl">Merchants</h1>
    <p class="text-moss">Places Squirrel remembers, and the bucket they go to.</p>
    <label class="mt-6 block max-w-md font-extrabold">Search <input v-model="search" type="search" placeholder="Merchant" class="field block w-full"></label>

    <div v-if="!rules?.length" class="sticker-card mt-6 flex items-center gap-4 p-6">
      <img src="/mascot.png" alt="" class="size-24 shrink-0">
      <div><h2 class="text-2xl">Nothing remembered yet</h2><p class="text-moss">When you change an entry's bucket on the Entries page, leave "Remember for this merchant" ticked. Later entries from that merchant go to the same bucket.</p></div>
    </div>
    <div v-else class="sticker-card mt-6 overflow-x-auto">
      <table class="striped w-full text-left">
        <thead class="bg-oat text-xs font-extrabold uppercase tracking-wide text-moss"><tr><th>Merchant</th><th>Bucket</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          <tr v-for="r in shown" :key="r.merchantKey" class="border-t-2 border-sage-deep hover:bg-sage-deep">
            <td class="font-extrabold">{{ r.merchantKey }}</td>
            <td>{{ r.bucket }}<template v-if="r.subcategory"> › {{ r.subcategory }}</template></td>
            <td class="text-right"><UButton variant="ghost" color="error" icon="i-heroicons-trash" @click="forget(r)">Delete</UButton></td>
          </tr>
        </tbody>
      </table>
      <p v-if="!shown.length" class="p-6 text-moss">No merchants match.</p>
    </div>
  </div>
</template>
