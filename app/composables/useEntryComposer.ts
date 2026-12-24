// Logging an entry from a line of text: send it, answer "create this category?", undo. Shared by the phone page and the desktop overview.
export interface ComposerResult {
  status: 'recorded' | 'clarify' | 'propose'
  reply: string
  entryId: number | null
  summary?: any
  clientId?: string
  category?: string
}

export function useEntryComposer() {
  const c = reactive({
    text: '',
    busy: false,
    error: '',
    result: null as ComposerResult | null,
    undone: false,
    undoError: '',
    // the answer to "create this category?"
    categoryName: '',
    answerError: '',
    /** Set after an entry is recorded or removed, so a page can pick a new quip or reload its figures. */
    recorded: 0,
  })
  let sentText = ''
  // Resending the same text after a failure reuses the id, so it cannot be recorded twice.
  let attempt: { text: string, clientId: string } | null = null

  async function send() {
    const value = c.text.trim()
    if (!value || c.busy) return
    if (attempt?.text !== value) attempt = { text: value, clientId: crypto.randomUUID() }
    sentText = value
    c.busy = true
    c.error = ''
    c.result = null
    c.undone = false
    c.undoError = ''
    try {
      c.result = await $fetch<ComposerResult>('/api/messages', { method: 'POST', body: { clientId: attempt.clientId, text: value } })
      attempt = null
      // keep the text after a question, so it can be completed and sent again
      if (c.result.status === 'recorded') { c.text = ''; c.recorded++ }
      if (c.result.status === 'propose') { c.categoryName = c.result.category ?? ''; c.answerError = '' }
    }
    catch (e: any) {
      c.error = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; send it again.'
    }
    finally {
      c.busy = false
    }
  }

  async function answer(choice: 'create' | 'other') {
    const proposal = c.result
    if (!proposal?.clientId || c.busy) return
    c.busy = true
    c.answerError = ''
    try {
      c.result = await $fetch<ComposerResult>(`/api/messages/${proposal.clientId}/resolve`, { method: 'POST', body: { choice, name: c.categoryName.trim() || undefined } })
      c.text = ''
      c.recorded++
    }
    catch (e: any) {
      c.result = proposal
      c.answerError = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; try again.'
    }
    finally {
      c.busy = false
    }
  }

  async function undo() {
    const id = c.result?.entryId
    if (!id) return
    c.undoError = ''
    try {
      await $fetch(`/api/entries/${id}`, { method: 'DELETE' })
      c.undone = true
      c.text = sentText // Undo puts the original text back in the box
      c.recorded++
    }
    catch {
      c.undoError = 'Undo failed, so the entry is still recorded. Try again.'
    }
  }

  return Object.assign(c, { send, answer, undo })
}
export type EntryComposer = ReturnType<typeof useEntryComposer>
