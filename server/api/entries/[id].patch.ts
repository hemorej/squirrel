import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { typesFor } from '../../../shared/utils/entryInput'
import { useDB } from '../../db'
import { buckets, entries, merchantRules, subcategories } from '../../db/schema'
import { merchantKey } from '../../parser/rules'

const optionalText = z.string().trim().max(200).nullable().transform(v => v || null)
const Body = z.object({
  bucketId: z.number().int().positive(),
  subcategoryId: z.number().int().positive().nullable(),
  type: z.enum(['expense', 'refund', 'contribution', 'withdrawal']),
  amountCents: z.number().int().positive().max(10_000_000),
  occurredOn: z.iso.date(),
  merchant: optionalText,
  note: optionalText,
  remember: z.boolean(),
})
const bad = (statusMessage: string) => createError({ statusCode: 400, statusMessage })

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = Body.safeParse(await readBody(event))
  if (!Number.isSafeInteger(id) || id <= 0 || !body.success) throw bad('Check the fields and try again.')
  const { remember, ...values } = body.data
  const db = useDB()

  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, values.bucketId))
  if (!bucket || !(typesFor(bucket.kind) as readonly string[]).includes(values.type)) throw bad('That type does not fit the bucket.')
  if (values.subcategoryId) {
    const [sub] = await db.select().from(subcategories).where(and(eq(subcategories.id, values.subcategoryId), eq(subcategories.bucketId, bucket.id)))
    if (!sub) throw bad('That subcategory belongs to another bucket.')
  }

  const remembered = await db.transaction(async (tx) => {
    const live = and(eq(entries.id, id), isNull(entries.deletedAt))
    const [before] = await tx.select().from(entries).where(live).for('update')
    if (!before) throw createError({ statusCode: 404, statusMessage: 'That entry no longer exists.' })
    await tx.update(entries).set({ ...values, updatedAt: new Date() }).where(live)

    // a rule is only learned from a reclassification
    const moved = before.bucketId !== values.bucketId || before.subcategoryId !== values.subcategoryId
    const key = values.merchant ? merchantKey(values.merchant) : ''
    if (!remember || !moved || !key) return false
    const rule = { bucketId: values.bucketId, subcategoryId: values.subcategoryId, updatedAt: new Date() }
    await tx.insert(merchantRules).values({ merchantKey: key, ...rule })
      .onConflictDoUpdate({ target: merchantRules.merchantKey, set: rule })
    return true
  })
  getLogger('entries').info('entries.updated', { requestId: event.context.requestId, entryId: id, remembered })
  return { remembered }
})
