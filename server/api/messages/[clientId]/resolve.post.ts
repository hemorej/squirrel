import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../../db'
import { buckets, entries, messages } from '../../../db/schema'
import { createBucket } from '../../../utils/newBucket'
import { recordedReply, safeReport } from '../../../utils/messages'

const Body = z.object({
  choice: z.enum(['create', 'other']),
  name: z.string().trim().min(1).max(60).optional(),
})

/** Answers the "create this category?" question: records the held entry in a new bucket or in Other. */
export default defineEventHandler(async (event) => {
  const clientId = z.uuid().safeParse(getRouterParam(event, 'clientId'))
  const body = Body.safeParse(await readBody(event))
  if (!clientId.success || !body.success) throw badRequest('Check the fields and try again.')
  const { choice, name } = body.data
  const db = useDB()

  const [message] = await db.select().from(messages).where(eq(messages.clientId, clientId.data))
  if (!message) throw createError({ statusCode: 404, statusMessage: 'That message was not found.' })
  // a second tap or a retry gets the first answer back
  if (message.status === 'recorded') return await recordedReply(message)
  const proposal = message.proposal
  if (message.status !== 'proposal' || !proposal) throw createError({ statusCode: 409, statusMessage: 'Nothing is waiting for an answer.' })

  const outcome = await db.transaction(async (tx) => {
    // only one answer may record it
    const [won] = await tx.update(messages).set({ status: 'recorded' })
      .where(and(eq(messages.id, message.id), eq(messages.status, 'proposal'))).returning({ id: messages.id })
    // lost the race: a concurrent request answered it first
    if (!won) return null

    let bucketId: number
    let created = false
    if (choice === 'other') {
      const [other] = await tx.select({ id: buckets.id }).from(buckets).where(eq(buckets.isFallback, true))
      bucketId = other!.id
    }
    else {
      const wanted = name ?? proposal.category
      const [same] = await tx.select().from(buckets).where(eq(buckets.name, wanted))
      if (same && (same.archivedAt || same.kind !== 'spend' || same.isFallback)) {
        throw createError({ statusCode: 409, statusMessage: 'A budget with that name already exists. Pick another name.' })
      }
      // an active spend bucket with that name is used as is, rather than refused
      // no budget yet, so no alerts: they would call the first entry "over budget"
      bucketId = same?.id ?? await createBucket(tx, { name: wanted, description: null, kind: 'spend', period: 'monthly' }, 0, { alerts: false })
      created = !same
    }
    const [row] = await tx.insert(entries).values({
      bucketId, messageId: message.id, type: proposal.type, amountCents: proposal.amountCents,
      occurredOn: proposal.occurredOn, merchant: proposal.merchant, note: proposal.note,
    }).returning({ id: entries.id })
    return { entryId: row!.id, bucketId, created }
  })
  if (!outcome) {
    // the status and the entry commit together, so a recorded message already has its entry
    const [now] = await db.select().from(messages).where(eq(messages.id, message.id))
    if (now?.status === 'recorded') return await recordedReply(now)
    throw createError({ statusCode: 409, statusMessage: 'That was already answered.' })
  }
  const { entryId, bucketId, created } = outcome

  getLogger('messages').info('messages.resolved', { requestId: event.context.requestId, messageId: message.id, entryId, choice, created })
  const report = await safeReport(entryId)
  // a brand new bucket has no budget, so showing it as "overspent" would only be noise
  const summary = report && created ? { ...report.summary, spend: null, noBudget: true } : report?.summary ?? null
  const reply = report && created ? report.reply.split('\n')[0]! : report?.reply ?? 'Recorded.'
  await db.update(messages).set({ reply }).where(eq(messages.id, message.id)).catch(() => {})
  if (!created) event.waitUntil(alertsAfterEntry(bucketId))
  return { status: 'recorded' as const, reply, entryId, summary }
})
