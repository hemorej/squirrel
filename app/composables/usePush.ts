// "Enable alerts": registers the service worker and saves this device's push subscription on the server.
const toBytes = (base64Url: string) => {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64Url.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0))
}

const saveSubscription = (subscription: PushSubscription) => $fetch('/api/push/subscribe', { method: 'POST', body: subscription.toJSON() })

export function usePush() {
  // 'checking' until the browser has been asked; iPhones only allow push once the app is on the Home Screen
  const state = ref<'checking' | 'unsupported' | 'needs-install' | 'off' | 'on' | 'denied'>('checking')
  const message = ref('')

  async function refresh() {
    const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches
    const ios = /iPhone|iPad/.test(navigator.userAgent)
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      state.value = ios && !standalone ? 'needs-install' : 'unsupported'
      return
    }
    if (Notification.permission === 'denied') {
      state.value = 'denied'
      return
    }
    const registration = await navigator.serviceWorker.getRegistration('/')
    const subscription = await registration?.pushManager.getSubscription()
    state.value = subscription ? 'on' : 'off'
    // Save it again on each visit, in case the server missed it when alerts were enabled.
    if (subscription) await saveSubscription(subscription).catch(() => {})
  }

  async function enable() {
    message.value = ''
    try {
      if (await Notification.requestPermission() !== 'granted') {
        state.value = 'denied'
        return
      }
      const { key } = await $fetch<{ key: string }>('/api/push/key')
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) })
      await saveSubscription(subscription)
      state.value = 'on'
    }
    catch (e: any) {
      message.value = e?.data?.statusMessage || 'Could not turn on alerts. Try again.'
    }
  }

  async function disable() {
    message.value = ''
    try {
      const subscription = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
      if (subscription) {
        await $fetch('/api/push/subscribe', { method: 'DELETE', body: { endpoint: subscription.endpoint } })
        await subscription.unsubscribe()
      }
      state.value = 'off'
    }
    catch {
      message.value = 'Could not turn off alerts. Try again.'
    }
  }

  async function test() {
    message.value = ''
    try {
      await $fetch('/api/push/test', { method: 'POST', body: {} })
      message.value = 'Sent. It should arrive in a moment.'
    }
    catch (e: any) {
      message.value = e?.data?.statusMessage || 'Could not send it.'
    }
  }

  onMounted(refresh)
  return { state, message, enable, disable, test }
}
