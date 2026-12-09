<script setup lang="ts">
// Deliberately plain: the visual design is being done separately.
const { clear } = useUserSession()
const push = usePush()

const text = ref('')
const busy = ref(false)
const error = ref('')
const result = ref<{ status: 'recorded' | 'clarify', reply: string, entryId: number | null } | null>(null)
const undone = ref(false)

// Resending the same text after a failure reuses the id, so it cannot be recorded twice.
let attempt: { text: string, clientId: string } | null = null

async function send() {
  const value = text.value.trim()
  if (!value || busy.value) return
  if (attempt?.text !== value) attempt = { text: value, clientId: crypto.randomUUID() }
  busy.value = true
  error.value = ''
  result.value = null
  undone.value = false
  try {
    result.value = await $fetch('/api/messages', { method: 'POST', body: { clientId: attempt.clientId, text: value } })
    attempt = null
    // keep the text after a question, so it can be completed and sent again
    if (result.value?.status === 'recorded') text.value = ''
  }
  catch (e: any) {
    error.value = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; send it again.'
  }
  finally {
    busy.value = false
  }
}

async function undo() {
  const id = result.value?.entryId
  if (!id) return
  try {
    await $fetch(`/api/entries/${id}`, { method: 'DELETE' })
    undone.value = true
  }
  catch {
    error.value = 'Undo failed. Try again.'
  }
}

async function signOut() {
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <main class="mx-auto max-w-md p-6">
    <h1 class="text-2xl font-semibold">Squirrel 🐿️</h1>
    <form class="mt-6 flex gap-2" @submit.prevent="send">
      <UInput v-model="text" class="flex-1" size="xl" :maxlength="500" placeholder="20$ cafe, dec 5" aria-label="New entry" autofocus />
      <UButton type="submit" size="xl" :loading="busy">Add</UButton>
    </form>
    <div aria-live="polite" class="mt-4">
      <p v-if="error" class="text-error">{{ error }}</p>
      <template v-if="result">
        <p class="whitespace-pre-line" :class="{ 'line-through': undone }">{{ result.reply }}</p>
        <p v-if="undone" class="mt-2">Removed.</p>
        <UButton v-else-if="result.entryId" class="mt-2" variant="outline" @click="undo">Undo</UButton>
      </template>
    </div>
    <div class="mt-8" aria-live="polite">
      <UButton v-if="push.state.value === 'off'" variant="outline" @click="push.enable()">Enable alerts</UButton>
      <template v-else-if="push.state.value === 'on'">
        <p>Alerts are on.</p>
        <UButton variant="ghost" size="sm" @click="push.test()">Send a test</UButton>
        <UButton variant="ghost" size="sm" @click="push.disable()">Turn off</UButton>
      </template>
      <p v-else-if="push.state.value === 'needs-install'">To get alerts, add Squirrel to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>
      <p v-else-if="push.state.value === 'denied'">Alerts are blocked. Allow notifications for Squirrel in your device settings.</p>
      <p v-if="push.message.value">{{ push.message.value }}</p>
    </div>
    <div class="mt-10 flex gap-4">
      <UButton class="hidden md:inline-flex" variant="ghost" to="/entries">Entries</UButton>
      <UButton class="hidden md:inline-flex" variant="ghost" to="/history">History</UButton>
      <UButton class="hidden md:inline-flex" variant="ghost" to="/buckets">Buckets</UButton>
      <UButton variant="ghost" @click="signOut">Sign out</UButton>
    </div>
  </main>
</template>
