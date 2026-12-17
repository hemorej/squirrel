import Anthropic from '@anthropic-ai/sdk'
import { and, eq, lt, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { createRateLimiter } from '../../../shared/utils/authRules'
import { useDB } from '../../db'
import { entries, messages } from '../../db/schema'
import { parseMessage } from '../../parser/claude'
import { InvalidParse } from '../../parser/rules'

const Body = z.object({ clientId: z.uuid(), text: z.string().trim().min(1).max(500) })
// daily cap on Claude calls (resets if the server restarts)
const allowCall = createRateLimiter(100, 24 * 60 * 60_000)
// an attempt older than this is presumed dead and may be taken over; well above the Claude call's worst case
const STALE_MS = 2 * 60_000

type Result =
  | { status: 'recorded' | 'clarify', reply: string, entryId: number | null, summary?: Awaited<ReturnType<typeof entryReport>>['summary'] | null }
  | { status: 'propose', reply: string, entryId: null, clientId: string, category: string }

export default defineEventHandler(async (event): Promise<Result> => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'Send a message of 1 to 500 characters.' })
  const { clientId, text } = body.data
  const db = useDB()
  const log = getLogger('messages')

  // Claim the message, so a retry or double tap never records it twice.
  let [message] = await db.insert(messages).values({ clientId, body: text, status: 'pending' }).onConflictDoNothing().returning()
  if (!message) {
    // retake it only if it failed, or its current attempt was left pending by a crash
    ;[message] = await db.update(messages)
      .set({ status: 'pending', claimedAt: new Date(), attempt: sql`${messages.attempt} + 1` })
      .where(and(eq(messages.clientId, clientId), or(
        eq(messages.status, 'failed'),
        and(eq(messages.status, 'pending'), lt(messages.claimedAt, new Date(Date.now() - STALE_MS))),
      )))
      .returning()
  }
  if (!message) {
    const [done] = await db.select().from(messages).where(eq(messages.clientId, clientId))
    if (!done || done.status === 'pending' || done.status === 'failed') {
      throw createError({ statusCode: 409, statusMessage: 'Still working on that one. Try again shortly.' })
    }
    if (done.status === 'clarify') return { status: 'clarify', reply: done.reply ?? '', entryId: null }
    if (done.status === 'proposal' && done.proposal) {
      return { status: 'propose', reply: done.reply ?? proposalQuestion(done.proposal.category), entryId: null, clientId, category: done.proposal.category }
    }
    return await recordedReply(done)
  }

  const { id: messageId, attempt } = message
  // only this attempt may change the message; a newer one may have taken it over
  const ours = and(eq(messages.id, messageId), eq(messages.attempt, attempt), eq(messages.status, 'pending'))
  const fail = async (statusCode: number, statusMessage: string) => {
    await db.update(messages).set({ status: 'failed' }).where(ours)
    return createError({ statusCode, statusMessage })
  }

  let parsed: Awaited<ReturnType<typeof parseMessage>>
  let bucketId: number
  let entryId: number
  try {
    if (!allowCall('claude')) throw await fail(429, 'Daily limit reached.')
    const { anthropicApiKey } = useRuntimeConfig()
    if (!anthropicApiKey) throw await fail(500, 'The Claude API key is not configured.')

    const { context, bucketRows, subRows } = await loadParserContext()
    try {
      // two tries at 20s stay under nginx's 60s proxy timeout
      parsed = await parseMessage(new Anthropic({ apiKey: anthropicApiKey, timeout: 20_000, maxRetries: 1 }), context, message.body)
    }
    catch (err) {
      if (!(err instanceof Anthropic.APIError) && !(err instanceof InvalidParse)) throw err
      log.error('messages.parse_failed', { requestId: event.context.requestId, messageId, reason: err.message.slice(0, 300) })
      throw await fail(502, 'Could not read that just now. Nothing was recorded.')
    }

    if (parsed.action === 'clarify') {
      const [won] = await db.update(messages).set({ status: 'clarify', reply: parsed.question }).where(ours).returning({ id: messages.id })
      if (!won) throw createError({ statusCode: 409, statusMessage: 'Still working on that one. Try again shortly.' })
      return { status: 'clarify', reply: parsed.question, entryId: null }
    }

    const entry = parsed
    if (entry.suggestedCategory) {
      // nothing fits: hold the entry until the owner says whether to create the category
      const reply = proposalQuestion(entry.suggestedCategory)
      const proposal = {
        type: entry.type as 'expense' | 'refund', amountCents: entry.amountCents, occurredOn: entry.occurredOn,
        merchant: entry.merchant, note: entry.note, category: entry.suggestedCategory,
      }
      const [won] = await db.update(messages).set({ status: 'proposal', reply, proposal }).where(ours).returning({ id: messages.id })
      if (!won) throw createError({ statusCode: 409, statusMessage: 'Still working on that one. Try again shortly.' })
      return { status: 'propose', reply, entryId: null, clientId, category: entry.suggestedCategory }
    }
    const bucket = bucketRows.find(b => b.name === entry.bucket)!
    bucketId = bucket.id
    entryId = await db.transaction(async (tx) => {
      const [won] = await tx.update(messages).set({ status: 'recorded' }).where(ours).returning({ id: messages.id })
      if (!won) throw createError({ statusCode: 409, statusMessage: 'Still working on that one. Try again shortly.' })
      const [row] = await tx.insert(entries).values({
        bucketId: bucket.id,
        subcategoryId: subRows.find(s => s.bucketId === bucket.id && s.name === entry.subcategory)?.id ?? null,
        messageId,
        type: entry.type,
        amountCents: entry.amountCents,
        occurredOn: entry.occurredOn,
        merchant: entry.merchant,
        note: entry.note,
      }).returning({ id: entries.id })
      return row!.id
    })
  }
  catch (err) {
    // anything unexpected must not leave the message pending, or every retry would be refused
    await db.update(messages).set({ status: 'failed' }).where(ours).catch(() => {})
    throw err
  }

  log.info('messages.recorded', { requestId: event.context.requestId, messageId, entryId })
  // the entry is committed: a failure from here on must not tell the phone that nothing was recorded
  const report = await safeReport(entryId)
  if (report) await db.update(messages).set({ reply: report.reply }).where(eq(messages.id, messageId)).catch(() => {})
  event.waitUntil(alertsAfterEntry(bucketId))
  return { status: 'recorded', reply: report?.reply ?? 'Recorded.', entryId, summary: report?.summary ?? null }
})
