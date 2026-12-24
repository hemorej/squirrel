import { z } from 'zod'
import { useDB } from '../../db'
import { entries } from '../../db/schema'

const optionalText = z.string().trim().max(200).nullable().transform(v => v || null)
const Body = z.object({
  bucketId: z.number().int().positive(),
  subcategoryId: z.number().int().positive().nullable(),
  type: z.enum(['expense', 'refund', 'contribution', 'withdrawal']),
  amountCents: z.number().int().positive().max(10_000_000),
  occurredOn: z.iso.date(),
  merchant: optionalText,
  note: optionalText,
})

/** Adds an entry by hand, e.g. a savings contribution. */
export default defineEventHandler(async (event) => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  // one transaction, so nothing can be archived between the check and the insert
  const row = await useDB().transaction(async (tx) => {
    const { bucket, sub } = await checkEntryFits(body.data, tx)
    if (bucket.archivedAt) throw badRequest('That budget is archived.')
    if (sub?.archivedAt) throw badRequest('That subcategory is archived.')
    const [inserted] = await tx.insert(entries).values(body.data).returning({ id: entries.id })
    return inserted!
  })
  getLogger('entries').info('entries.created', { requestId: event.context.requestId, entryId: row.id, by: 'hand' })
  event.waitUntil(alertsAfterEntry(body.data.bucketId))
  return { id: row.id }
})
