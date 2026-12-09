import { eq } from 'drizzle-orm'
import { useDB } from '../../db'
import { buckets, merchantRules, subcategories } from '../../db/schema'

export default defineEventHandler(() =>
  useDB().select({ merchantKey: merchantRules.merchantKey, bucket: buckets.name, subcategory: subcategories.name })
    .from(merchantRules)
    .innerJoin(buckets, eq(merchantRules.bucketId, buckets.id))
    .leftJoin(subcategories, eq(merchantRules.subcategoryId, subcategories.id))
    .orderBy(merchantRules.merchantKey))
