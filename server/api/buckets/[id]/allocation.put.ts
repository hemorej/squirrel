import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { periodStart } from '../../../../shared/utils/budget'
import { useDB } from '../../../db'
import { allocations, buckets } from '../../../db/schema'
import { todayInToronto } from '../../../utils/ledger'

const Body = z.object({ amountCents: z.number().int().min(0).max(100_000_000) })

/** Sets the budget or savings target from the current period on. Earlier periods keep what they had. */
export default defineEventHandler(async (event) => {
  const bucketId = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Enter an amount from 0 to 1,000,000.')
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, bucketId))
  if (!bucket || bucket.isFallback || !bucket.period) throw badRequest('That budget has no amount to set.')
  const effectiveFrom = periodStart(bucket.period, todayInToronto())
  await db.insert(allocations).values({ bucketId, effectiveFrom, amountCents: body.data.amountCents })
    .onConflictDoUpdate({ target: [allocations.bucketId, allocations.effectiveFrom], set: { amountCents: body.data.amountCents } })
  getLogger('buckets').info('buckets.allocation', { requestId: event.context.requestId, bucketId, effectiveFrom })
  return { effectiveFrom }
})
