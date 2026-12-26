// Logging entries from lines of text: send them, answer "create this category?", undo. Shared by the phone page and the desktop overview.
// Each box is its own message with its own clientId, so one failing or waiting on a question does not hold up the others.
export interface ComposerResult {
  status: 'recorded' | 'clarify' | 'propose'
  reply: string
  entryId: number | null
  summary?: any
  clientId?: string
  category?: string
}

/** One box of text, and after it is recorded, its result card. */
export interface EntryItem {
  key: number
  text: string
  /** The text as last sent. */
  sentText: string
  busy: boolean
  error: string
  result: ComposerResult | null
  undoing: boolean
  undone: boolean
  undoError: string
  /** The figures could not be read again, so they may be out of date. */
  stale: boolean
  // the answer to "create this category?"
  categoryName: string
  answerError: string
  send: () => Promise<void>
  answer: (choice: 'create' | 'other') => Promise<void>
  undo: () => Promise<void>
}

export const MAX_BOXES = 5

export function useEntryComposer() {
  let keys = 0
  const c = reactive({
    boxes: [] as EntryItem[],
    /** Recorded entries, newest batch only. */
    done: [] as EntryItem[],
    /** Counts entries recorded or removed, so a page can pick a new quip or reload its figures. */
    recorded: 0,
  })
  // one answer at a time: two answers creating the same category at once would collide
  let answers: Promise<unknown> = Promise.resolve()

  function newItem(): EntryItem {
    // Resending the same text after a failure reuses the id, so it cannot be recorded twice.
    let attempt: { text: string, clientId: string } | null = null

    const item: EntryItem = reactive({
      key: ++keys,
      text: '',
      sentText: '',
      busy: false,
      error: '',
      result: null as ComposerResult | null,
      undoing: false,
      undone: false,
      undoError: '',
      stale: false,
      categoryName: '',
      answerError: '',
      send,
      answer,
      undo,
    })

    async function send() {
      const value = item.text.trim()
      if (!value || item.busy) return
      if (attempt?.text !== value) attempt = { text: value, clientId: crypto.randomUUID() }
      item.sentText = value
      item.busy = true
      item.error = ''
      item.result = null
      try {
        const result = await $fetch<ComposerResult>('/api/messages', { method: 'POST', body: { clientId: attempt.clientId, text: value } })
        attempt = null
        item.result = result
        // a question keeps the box, so the text can be completed and sent again
        if (result.status === 'recorded') finish(item)
        if (result.status === 'propose') { item.categoryName = result.category ?? ''; item.answerError = '' }
      }
      catch (e: any) {
        item.error = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; send it again.'
      }
      finally {
        item.busy = false
      }
    }

    async function answer(choice: 'create' | 'other') {
      const proposal = item.result
      if (!proposal?.clientId || item.busy) return
      item.busy = true
      item.answerError = ''
      const run = answers.then(() => $fetch<ComposerResult>(`/api/messages/${proposal.clientId}/resolve`, { method: 'POST', body: { choice, name: item.categoryName.trim() || undefined } }))
      answers = run.catch(() => {})
      try {
        item.result = await run
        finish(item)
      }
      catch (e: any) {
        item.answerError = e?.data?.statusMessage || 'No connection. Nothing may have been recorded; try again.'
      }
      finally {
        item.busy = false
      }
    }

    async function undo() {
      const id = item.result?.entryId
      // a second tap would put the text back twice, and both copies would be recorded
      if (!id || item.undoing || item.undone) return
      item.undoError = ''
      if (!spareBox() && c.boxes.length >= MAX_BOXES) {
        item.undoError = 'Clear a box first, so the text has somewhere to go. The entry is still recorded.'
        return
      }
      item.undoing = true
      try {
        await $fetch(`/api/entries/${id}`, { method: 'DELETE' })
      }
      catch {
        item.undoError = 'Undo failed, so the entry is still recorded. Try again.'
        return
      }
      finally {
        item.undoing = false
      }
      item.undone = true
      // Undo puts the original text back in a box, without overwriting anything typed
      let box = spareBox()
      if (!box) {
        box = newItem()
        c.boxes.push(box)
      }
      box.text = item.sentText
      c.recorded++
      await refreshCards()
    }

    return item
  }

  const spareBox = () => c.boxes.find(b => !b.text.trim() && !b.busy && !b.result && !b.error)

  /** Moves a recorded box to the result cards. */
  function finish(item: EntryItem) {
    const at = c.boxes.findIndex(b => b.key === item.key)
    if (at === -1) return
    // text edited while a question was open has not been sent: keep it in a fresh box
    const unsent = item.text.trim() === item.sentText ? '' : item.text
    c.done.push(item)
    if (unsent) {
      const box = newItem()
      box.text = unsent
      c.boxes.splice(at, 1, box)
    }
    else {
      c.boxes.splice(at, 1)
      if (!c.boxes.length) c.boxes.push(newItem())
    }
    c.recorded++
  }

  /** Cards recorded side by side can show totals from before the others landed, so read them again. */
  async function refreshCards() {
    const cards = c.done.filter(i => !i.undone && i.result?.entryId)
    await Promise.all(cards.map(async (i) => {
      try {
        i.result!.summary = await $fetch(`/api/entries/${i.result!.entryId}/report`)
        i.stale = false
      }
      catch {
        // the entry is recorded: keep the figures it came back with, and say so
        i.stale = true
      }
    }))
  }

  /** A box is sent if it has text, unless it shows a question that text has already asked. */
  const sendable = (b: EntryItem) => !!b.text.trim() && !(b.result && b.text.trim() === b.sentText)

  const busy = computed(() => c.boxes.some(b => b.busy))
  // once everything has settled: a batch, a "Try again" or an answered question
  watch(busy, (now) => { if (!now && c.done.length > 1) refreshCards() })
  const canSend = computed(() => !busy.value && c.boxes.some(sendable))
  const canAdd = computed(() => c.boxes.length < MAX_BOXES)

  async function send() {
    if (!canSend.value) return
    // a new batch clears the old cards; fixing a box left over from a batch keeps them, and their Undo
    // a card whose undo is still running also stays, so a failure is seen
    if (!c.boxes.some(b => b.error || b.result)) c.done = c.done.filter(i => i.undoing)
    const batch = c.boxes.filter(sendable)
    await Promise.all(batch.map(b => b.send()))
  }

  function add() {
    if (canAdd.value) c.boxes.push(newItem())
  }

  function remove(key: number) {
    if (c.boxes.length > 1) c.boxes = c.boxes.filter(b => b.key !== key)
  }

  // a box emptied after an error or a request for detail has nothing left to lose
  useLeaveGuard(() => c.boxes.some(b => !!b.text.trim() || b.busy || b.result?.status === 'propose') || c.done.some(i => i.undoing))

  c.boxes.push(newItem())
  return reactive(Object.assign(c, { send, add, remove, busy, canSend, canAdd }))
}
export type EntryComposer = ReturnType<typeof useEntryComposer>
