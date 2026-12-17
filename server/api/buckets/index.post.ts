import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../db'
import { buckets } from '../../db/schema'
import { createBucket } from '../../utils/newBucket'

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).nullable().transform(v => v || null),
  kind: z.enum(['spend', 'savings']),
  period: z.enum(['monthly', 'yearly']),
  amountCents: z.number().int().min(0).max(100_000_000),
})

export default defineEventHandler(async (event) => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const { amountCents, ...values } = body.data
  if (values.kind === 'savings' && values.period !== 'yearly') throw badRequest('Savings targets are yearly.')
  const db = useDB()
  const [taken] = await db.select({ id: buckets.id }).from(buckets).where(eq(buckets.name, values.name))
  if (taken) throw createError({ statusCode: 409, statusMessage: 'A bucket with that name already exists.' })

  const id = await db.transaction(tx => createBucket(tx, values, amountCents))
  getLogger('buckets').info('buckets.created', { requestId: event.context.requestId, bucketId: id })
  return { id }
})
