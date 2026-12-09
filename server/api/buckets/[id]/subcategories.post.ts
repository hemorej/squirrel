import { and, count, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../../db'
import { buckets, entries, subcategories } from '../../../db/schema'

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).nullable().transform(v => v || null),
})

export default defineEventHandler(async (event) => {
  const bucketId = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, bucketId))
  if (!bucket || bucket.isFallback) throw badRequest('That bucket cannot have subcategories.')
  const [taken] = await db.select({ id: subcategories.id }).from(subcategories)
    .where(and(eq(subcategories.bucketId, bucketId), eq(subcategories.name, body.data.name)))
  if (taken) throw createError({ statusCode: 409, statusMessage: 'That subcategory already exists.' })
  const [row] = await db.insert(subcategories).values({ bucketId, ...body.data }).returning({ id: subcategories.id })
  const [left] = await db.select({ n: count() }).from(entries)
    .where(and(eq(entries.bucketId, bucketId), isNull(entries.subcategoryId), isNull(entries.deletedAt)))
  return { id: row!.id, uncategorized: left!.n }
})
