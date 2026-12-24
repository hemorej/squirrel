import type { Ref } from 'vue'

/** The last value that loaded. useFetch clears its data when a refresh fails; this keeps the figures on screen. */
export function useLastLoaded<T>(data: Ref<T | undefined>) {
  const last = shallowRef(data.value)
  watch(data, (value) => { if (value !== undefined) last.value = value })
  return last
}
