import { and, eq } from 'drizzle-orm'
import { typesFor } from '../../shared/utils/entryInput'
import { useDB } from '../db'
import { buckets, subcategories } from '../db/schema'

export const badRequest = (statusMessage: string) => createError({ statusCode: 400, statusMessage })

type Reader = Pick<ReturnType<typeof useDB>, 'select'>

/**
 * The type must suit the bucket and the subcategory must belong to it. Returns both.
 * Inside a transaction the rows are share-locked, so they cannot be archived until it ends.
 */
export async function checkEntryFits(values: { bucketId: number, subcategoryId: number | null, type: string }, db: Reader = useDB()) {
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, values.bucketId)).for('share')
  if (!bucket || !(typesFor(bucket.kind) as readonly string[]).includes(values.type)) throw badRequest('That type does not fit the bucket.')
  let sub: typeof subcategories.$inferSelect | null = null
  if (values.subcategoryId) {
    ;[sub = null] = await db.select().from(subcategories)
      .where(and(eq(subcategories.id, values.subcategoryId), eq(subcategories.bucketId, bucket.id))).for('share')
    if (!sub) throw badRequest('That subcategory belongs to another bucket.')
  }
  return { bucket, sub }
}

export function idParam(event: Parameters<typeof getRouterParam>[0], name = 'id') {
  const id = Number(getRouterParam(event, name))
  if (!Number.isSafeInteger(id) || id <= 0) throw badRequest('Bad id')
  return id
}
