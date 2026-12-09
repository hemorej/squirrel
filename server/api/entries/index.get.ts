import { and, desc, eq, gte, isNull, lte } from 'drizzle-orm'
import { z } from 'zod'
import { useDB } from '../../db'
import { buckets, entries, subcategories } from '../../db/schema'

const Query = z.object({ year: z.coerce.number().int().min(2000).max(2100), bucketId: z.coerce.number().int().positive().optional() })

export default defineEventHandler(async (event) => {
  const query = Query.safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Bad filter' })
  const { year, bucketId } = query.data
  const db = useDB()
  const [rows, bucketRows, subRows] = await Promise.all([
    db.select().from(entries).where(and(
      isNull(entries.deletedAt),
      gte(entries.occurredOn, `${year}-01-01`),
      lte(entries.occurredOn, `${year}-12-31`),
      bucketId ? eq(entries.bucketId, bucketId) : undefined,
    )).orderBy(desc(entries.occurredOn), desc(entries.id)),
    db.select({ id: buckets.id, name: buckets.name, kind: buckets.kind }).from(buckets).orderBy(buckets.id),
    db.select({ id: subcategories.id, bucketId: subcategories.bucketId, name: subcategories.name }).from(subcategories).orderBy(subcategories.id),
  ])
  return { entries: rows, buckets: bucketRows, subcategories: subRows }
})
