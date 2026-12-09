import { and, eq } from 'drizzle-orm'
import { typesFor } from '../../shared/utils/entryInput'
import { useDB } from '../db'
import { buckets, subcategories } from '../db/schema'

export const badRequest = (statusMessage: string) => createError({ statusCode: 400, statusMessage })

/** The type must suit the bucket and the subcategory must belong to it. Returns the bucket. */
export async function checkEntryFits(values: { bucketId: number, subcategoryId: number | null, type: string }) {
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, values.bucketId))
  if (!bucket || !(typesFor(bucket.kind) as readonly string[]).includes(values.type)) throw badRequest('That type does not fit the bucket.')
  if (values.subcategoryId) {
    const [sub] = await db.select().from(subcategories).where(and(eq(subcategories.id, values.subcategoryId), eq(subcategories.bucketId, bucket.id)))
    if (!sub) throw badRequest('That subcategory belongs to another bucket.')
  }
  return bucket
}

export function idParam(event: Parameters<typeof getRouterParam>[0], name = 'id') {
  const id = Number(getRouterParam(event, name))
  if (!Number.isSafeInteger(id) || id <= 0) throw badRequest('Bad id')
  return id
}
