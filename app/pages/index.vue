<script setup lang="ts">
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
  <main class="mx-auto flex min-h-dvh max-w-md flex-col gap-5 p-6">
    <header class="flex items-center gap-3">
      <SquirrelMascot pose="ready" :size="44" />
      <h1 class="text-3xl">Squirrel</h1>
    </header>

    <form class="flex flex-col gap-3" @submit.prevent="send">
      <label for="entry" class="text-sm font-extrabold uppercase tracking-wide text-muted">What did you stash?</label>
      <div class="flex gap-2">
        <UInput id="entry" v-model="text" class="flex-1" size="xl" :maxlength="500" placeholder="20$ cafe, dec 5" aria-label="New entry" autofocus />
        <UButton type="submit" size="xl" :loading="busy" icon="i-heroicons-plus-circle">{{ busy ? 'Adding' : 'Add' }}</UButton>
      </div>
    </form>

    <div aria-live="polite" class="flex flex-col gap-3">
      <div v-if="error" class="sticker-card flex items-start gap-3 p-4" role="alert">
        <SquirrelMascot pose="oops" :size="64" />
        <div class="flex flex-col gap-1">
          <p class="flex items-center gap-1 font-display text-lg text-tomato-800">
            <UIcon name="i-heroicons-exclamation-triangle" class="size-5" />Nothing was recorded.
          </p>
          <p class="text-sm text-muted">{{ error }}</p>
        </div>
      </div>

      <div v-else-if="result && undone" class="sticker-card flex items-center gap-3 p-4">
        <SquirrelMascot pose="tucked" :size="64" />
        <p class="font-display text-lg">Undone. Out of the stash.</p>
      </div>

      <div v-else-if="result?.status === 'clarify'" class="sticker-card flex items-start gap-3 p-4">
        <SquirrelMascot pose="asking" :size="64" />
        <div class="flex flex-col gap-1">
          <p class="flex items-center gap-1 text-sm font-extrabold uppercase tracking-wide text-lake-800">
            <UIcon name="i-heroicons-information-circle" class="size-5" />One question
          </p>
          <p class="whitespace-pre-line font-display text-lg">{{ result.reply }}</p>
        </div>
      </div>

      <div v-else-if="result" class="sticker-card flex flex-col gap-3 p-4">
        <div class="flex items-start gap-3">
          <SquirrelMascot pose="stashed" :size="64" />
          <div class="flex flex-col gap-1">
            <p class="flex items-center gap-1 text-sm font-extrabold uppercase tracking-wide text-leaf-800">
              <UIcon name="i-heroicons-check-circle" class="size-5" />Stashed!
            </p>
            <p class="whitespace-pre-line">{{ result.reply }}</p>
          </div>
        </div>
        <UButton v-if="result.entryId" variant="outline" icon="i-heroicons-arrow-uturn-left" class="self-start" @click="undo">Undo</UButton>
      </div>
    </div>

    <div class="flex flex-col gap-2" aria-live="polite">
      <UButton v-if="push.state.value === 'off'" variant="outline" icon="i-heroicons-bell" class="self-start" @click="push.enable()">Enable alerts</UButton>
      <div v-else-if="push.state.value === 'on'" class="flex flex-wrap items-center gap-2">
        <p class="flex items-center gap-1 text-sm font-extrabold uppercase tracking-wide text-leaf-800">
          <UIcon name="i-heroicons-bell" class="size-5" />Alerts are on
        </p>
        <UButton variant="ghost" size="sm" color="neutral" @click="push.test()">Send a test</UButton>
        <UButton variant="ghost" size="sm" color="neutral" @click="push.disable()">Turn off</UButton>
      </div>
      <p v-else-if="push.state.value === 'needs-install'" class="text-sm text-muted">To get alerts, add Squirrel to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>
      <p v-else-if="push.state.value === 'denied'" class="text-sm text-muted">Alerts are blocked. Allow notifications for Squirrel in your device settings.</p>
      <p v-if="push.message.value" class="text-sm text-muted">{{ push.message.value }}</p>
    </div>

    <footer class="mt-auto flex items-center justify-between pt-6">
      <UButton variant="ghost" color="neutral" icon="i-heroicons-arrow-right-start-on-rectangle" @click="signOut">Sign out</UButton>
      <UButton class="hidden md:inline-flex" variant="ghost" color="neutral" to="/entries">Entries</UButton>
      <UButton class="hidden md:inline-flex" variant="ghost" color="neutral" to="/history">History</UButton>
      <UButton class="hidden md:inline-flex" variant="ghost" color="neutral" to="/buckets">Buckets</UButton>
    </footer>
  </main>
</template>
