import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../db'
import { buckets } from '../../db/schema'

const Body = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(300).nullable().transform(v => v || null).optional(),
  archived: z.boolean().optional(),
})

/** Rename, describe, archive or restore. Archived buckets keep their entries but are no longer offered to Claude. */
export default defineEventHandler(async (event) => {
  const id = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const { archived, ...rest } = body.data
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, id))
  if (!bucket) throw createError({ statusCode: 404, statusMessage: 'No such bucket.' })
  if (bucket.isFallback && (archived || (rest.name && rest.name !== bucket.name))) throw badRequest('The fallback bucket cannot be renamed or archived.')
  if (rest.name && rest.name !== bucket.name) {
    const [taken] = await db.select({ id: buckets.id }).from(buckets).where(eq(buckets.name, rest.name))
    if (taken) throw createError({ statusCode: 409, statusMessage: 'A bucket with that name already exists.' })
  }
  await db.update(buckets).set({ ...rest, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }) }).where(eq(buckets.id, id))
  getLogger('buckets').info('buckets.updated', { requestId: event.context.requestId, bucketId: id })
  return { ok: true }
})
