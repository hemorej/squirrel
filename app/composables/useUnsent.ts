const QUESTION = 'Some entries have not been recorded, and leaving loses them. Leave anyway?'

/** Whether leaving the page would lose text, a question or a request. Set by the entry composer. */
const useUnsent = () => useState('unsent', () => false)

/** Asks before the page is left, by a link, Back, a reload or closing the tab, while `unsent` is true. Call it in a page's setup. */
export function useLeaveGuard(unsent: () => boolean) {
  const state = useUnsent()
  watch(unsent, (now) => { state.value = now }, { immediate: true })
  onBeforeRouteLeave(() => !state.value || confirm(QUESTION))

  const unload = (event: BeforeUnloadEvent) => { if (state.value) event.preventDefault() }
  onMounted(() => addEventListener('beforeunload', unload))
  onBeforeUnmount(() => {
    removeEventListener('beforeunload', unload)
    state.value = false
  })
}

/** Signs out. It asks first, because once the session is gone, staying on the page would not save anything. */
export function useSignOut() {
  const { clear } = useUserSession()
  const state = useUnsent()
  return async () => {
    if (state.value && !confirm(QUESTION)) return
    await clear()
    state.value = false
    await navigateTo('/login')
  }
}
