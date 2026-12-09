import Anthropic from '@anthropic-ai/sdk'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { createRateLimiter } from '../../../../shared/utils/authRules'
import { useDB } from '../../../db'
import { buckets, entries, messages, subcategories } from '../../../db/schema'
import { categorize } from '../../../parser/recategorize'
import { InvalidParse } from '../../../parser/rules'

// one Claude call per request, kept small enough to finish within nginx's 60s proxy timeout
const BATCH = 100
// daily cap on Claude calls (resets if the server restarts)
const allowCall = createRateLimiter(20, 24 * 60 * 60_000)

/** Gives a subcategory to the bucket's entries that have none, newest first. */
export default defineEventHandler(async (event) => {
  const bucketId = idParam(event)
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, bucketId))
  if (!bucket || bucket.isFallback) throw badRequest('That bucket cannot have subcategories.')
  const subs = await db.select().from(subcategories)
    .where(and(eq(subcategories.bucketId, bucketId), isNull(subcategories.archivedAt)))
  const list = await db.select({ id: entries.id, merchant: entries.merchant, note: entries.note, message: messages.body })
    .from(entries)
    .leftJoin(messages, eq(entries.messageId, messages.id))
    .where(and(eq(entries.bucketId, bucketId), isNull(entries.subcategoryId), isNull(entries.deletedAt)))
    .orderBy(desc(entries.occurredOn), desc(entries.id))
    .limit(BATCH)
  if (!subs.length || !list.length) return { checked: 0, updated: 0 }

  if (!allowCall('claude')) throw createError({ statusCode: 429, statusMessage: 'Daily limit reached.' })
  const { anthropicApiKey } = useRuntimeConfig()
  if (!anthropicApiKey) throw createError({ statusCode: 500, statusMessage: 'The Claude API key is not configured.' })

  let picked: Map<number, string>
  try {
    picked = await categorize(
      new Anthropic({ apiKey: anthropicApiKey, timeout: 50_000, maxRetries: 0 }),
      { name: bucket.name, description: bucket.description },
      subs.map(s => ({ name: s.name, description: s.description })),
      list,
    )
  }
  catch (err) {
    if (!(err instanceof Anthropic.APIError) && !(err instanceof InvalidParse)) throw err
    getLogger('buckets').error('buckets.recategorize_failed', { requestId: event.context.requestId, bucketId, reason: err.message.slice(0, 300) })
    throw createError({ statusCode: 502, statusMessage: 'Could not re-categorize just now. Nothing was changed.' })
  }

  const updated = await db.transaction(async (tx) => {
    let count = 0
    for (const sub of subs) {
      const ids = [...picked].filter(([, name]) => name === sub.name).map(([id]) => id)
      if (!ids.length) continue
      // skip anything moved, categorized or deleted while Claude was thinking
      const rows = await tx.update(entries).set({ subcategoryId: sub.id, updatedAt: new Date() })
        .where(and(inArray(entries.id, ids), eq(entries.bucketId, bucketId), isNull(entries.subcategoryId), isNull(entries.deletedAt)))
        .returning({ id: entries.id })
      count += rows.length
    }
    return count
  })
  getLogger('buckets').info('buckets.recategorized', { requestId: event.context.requestId, bucketId, checked: list.length, updated })
  return { checked: list.length, updated }
})
