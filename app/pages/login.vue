<script setup lang="ts">
const { register, authenticate } = useWebAuthn()
const { fetch: fetchSession } = useUserSession()
const route = useRoute()

// The setup token travels in the URL fragment, which is never sent to the server or its logs.
// Read after mount: the server never sees the fragment.
const token = ref('')
onMounted(() => { token.value = new URLSearchParams(route.hash.slice(1)).get('token') ?? '' })

const busy = ref(false)
const error = ref('')

async function run(action: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await action()
    await fetchSession()
    await navigateTo('/', { replace: true })
  }
  catch (e: any) {
    error.value = e?.data?.message || 'That did not work. Try again.'
  }
  finally {
    busy.value = false
  }
}

const createPasskey = () => run(() => register({ userName: 'owner', token: token.value } as { userName: string }))
const signIn = () => run(() => authenticate())
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
    <SquirrelMascot v-if="token" pose="key" :size="160" />
    <img v-else src="/logo.png" alt="" class="size-40">
    <h1 class="text-4xl">Squirrel</h1>
    <p class="text-muted">{{ token ? 'Your face or fingerprint is the key.' : 'Welcome back.' }}</p>
    <UButton v-if="token" size="xl" block icon="i-heroicons-key" :loading="busy" @click="createPasskey">
      Create passkey
    </UButton>
    <UButton v-else size="xl" block icon="i-heroicons-key" :loading="busy" @click="signIn">
      Sign in with passkey
    </UButton>
    <p v-if="error" class="flex items-center justify-center gap-1 font-bold text-tomato-800" role="alert">
      <UIcon name="i-heroicons-exclamation-triangle" class="size-5" />{{ error }}
    </p>
  </main>
</template>
