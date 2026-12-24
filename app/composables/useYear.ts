/** The year filter. A typed year applies on Enter or when the field is left, and only if the API accepts it. */
export function useYear() {
  const year = ref(new Date().getFullYear())
  function changeYear(event: Event) {
    const input = event.target as HTMLInputElement
    const typed = Number(input.value)
    if (Number.isInteger(typed) && typed >= 2000 && typed <= 2100) year.value = typed
    else input.value = String(year.value)
  }
  return { year, changeYear }
}
