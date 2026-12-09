import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { periodStart } from '../../../shared/utils/budget'
import { useDB } from '../../db'
import { alertRules, allocations, buckets } from '../../db/schema'
import { todayInToronto } from '../../utils/ledger'

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).nullable().transform(v => v || null),
  kind: z.enum(['spend', 'savings']),
  period: z.enum(['monthly', 'yearly']),
  amountCents: z.number().int().min(0).max(100_000_000),
})

// The same starting alerts the first buckets got (SPEC.md section 3).
const defaultAlerts = {
  spend: [['threshold', 50], ['threshold', 80], ['threshold', 100], ['pace', 15]],
  savings: [['milestone', 50], ['milestone', 100], ['behind', 10]],
} as const

export default defineEventHandler(async (event) => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const { amountCents, ...values } = body.data
  if (values.kind === 'savings' && values.period !== 'yearly') throw badRequest('Savings targets are yearly.')
  const db = useDB()
  const [taken] = await db.select({ id: buckets.id }).from(buckets).where(eq(buckets.name, values.name))
  if (taken) throw createError({ statusCode: 409, statusMessage: 'A bucket with that name already exists.' })

  const startsOn = periodStart(values.period, todayInToronto())
  const id = await db.transaction(async (tx) => {
    const [bucket] = await tx.insert(buckets).values({ ...values, startsOn }).returning({ id: buckets.id })
    await tx.insert(allocations).values({ bucketId: bucket!.id, effectiveFrom: startsOn, amountCents })
    await tx.insert(alertRules).values(defaultAlerts[values.kind].map(([kind, percent]) => ({ bucketId: bucket!.id, kind, percent })))
    return bucket!.id
  })
  getLogger('buckets').info('buckets.created', { requestId: event.context.requestId, bucketId: id })
  return { id }
})
