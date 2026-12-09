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
  <main class="mx-auto max-w-md p-6 text-center">
    <h1 class="text-2xl font-semibold">Squirrel 🐿️</h1>
    <UButton v-if="token" class="mt-6" size="xl" block :loading="busy" @click="createPasskey">
      Create passkey
    </UButton>
    <UButton v-else class="mt-6" size="xl" block :loading="busy" @click="signIn">
      Sign in with passkey
    </UButton>
    <p v-if="error" class="mt-4 text-error" role="alert">{{ error }}</p>
  </main>
</template>
