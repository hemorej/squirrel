import Anthropic from '@anthropic-ai/sdk'
import { and, eq, lt, or } from 'drizzle-orm'
import { z } from 'zod'
import { createRateLimiter } from '../../../shared/utils/authRules'
import { useDB } from '../../db'
import { entries, messages } from '../../db/schema'
import { parseMessage } from '../../parser/claude'
import { InvalidParse } from '../../parser/rules'

const Body = z.object({ clientId: z.uuid(), text: z.string().trim().min(1).max(500) })
// daily cap on Claude calls (resets if the server restarts)
const allowCall = createRateLimiter(100, 24 * 60 * 60_000)

type Result = { status: 'recorded' | 'clarify', reply: string, entryId: number | null, summary?: Awaited<ReturnType<typeof summarizeEntry>> | null }

export default defineEventHandler(async (event): Promise<Result> => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'Send a message of 1 to 500 characters.' })
  const { clientId, text } = body.data
  const db = useDB()
  const log = getLogger('messages')

  // Claim the message, so a retry or double tap never records it twice.
  let [message] = await db.insert(messages).values({ clientId, body: text, status: 'pending' }).onConflictDoNothing().returning()
  if (!message) {
    // retake it only if it failed, or was left pending by a crash
    ;[message] = await db.update(messages).set({ status: 'pending' })
      .where(and(eq(messages.clientId, clientId), or(
        eq(messages.status, 'failed'),
        and(eq(messages.status, 'pending'), lt(messages.createdAt, new Date(Date.now() - 2 * 60_000))),
      )))
      .returning()
  }
  if (!message) {
    const [done] = await db.select().from(messages).where(eq(messages.clientId, clientId))
    if (!done || done.status === 'pending' || done.status === 'failed') {
      throw createError({ statusCode: 409, statusMessage: 'Still working on that one. Try again shortly.' })
    }
    const [entry] = await db.select().from(entries).where(eq(entries.messageId, done.id))
    return { status: done.status, reply: done.reply ?? '', entryId: entry && !entry.deletedAt ? entry.id : null }
  }

  const messageId = message.id
  const fail = async (statusCode: number, statusMessage: string) => {
    await db.update(messages).set({ status: 'failed' }).where(eq(messages.id, messageId))
    return createError({ statusCode, statusMessage })
  }

  if (!allowCall('claude')) throw await fail(429, 'Daily limit reached.')
  const { anthropicApiKey } = useRuntimeConfig()
  if (!anthropicApiKey) throw await fail(500, 'The Claude API key is not configured.')

  const { context, bucketRows, subRows } = await loadParserContext()
  let parsed
  try {
    parsed = await parseMessage(new Anthropic({ apiKey: anthropicApiKey, timeout: 30_000, maxRetries: 1 }), context, message.body)
  }
  catch (err) {
    if (!(err instanceof Anthropic.APIError) && !(err instanceof InvalidParse)) throw err
    log.error('messages.parse_failed', { requestId: event.context.requestId, messageId, reason: err.message.slice(0, 300) })
    throw await fail(502, 'Could not read that just now. Nothing was recorded.')
  }

  if (parsed.action === 'clarify') {
    await db.update(messages).set({ status: 'clarify', reply: parsed.question }).where(eq(messages.id, messageId))
    return { status: 'clarify', reply: parsed.question, entryId: null }
  }

  const bucket = bucketRows.find(b => b.name === parsed.bucket)!
  const entryId = await db.transaction(async (tx) => {
    const [entry] = await tx.insert(entries).values({
      bucketId: bucket.id,
      subcategoryId: subRows.find(s => s.bucketId === bucket.id && s.name === parsed.subcategory)?.id ?? null,
      messageId,
      type: parsed.type,
      amountCents: parsed.amountCents,
      occurredOn: parsed.occurredOn,
      merchant: parsed.merchant,
      note: parsed.note,
    }).returning({ id: entries.id })
    await tx.update(messages).set({ status: 'recorded' }).where(eq(messages.id, messageId))
    return entry!.id
  })
  const reply = await describeEntry(entryId)
  await db.update(messages).set({ reply }).where(eq(messages.id, messageId))
  log.info('messages.recorded', { requestId: event.context.requestId, messageId, entryId })
  await alertsAfterEntry(bucket.id)
  return { status: 'recorded', reply, entryId, summary: await summarizeEntry(entryId) }
})
