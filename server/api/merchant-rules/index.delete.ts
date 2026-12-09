import { eq } from 'drizzle-orm'
import { useDB } from '../../db'
import { merchantRules } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const key = getQuery(event).merchantKey
  if (typeof key !== 'string' || !key) throw createError({ statusCode: 400, statusMessage: 'Missing merchant' })
  await useDB().delete(merchantRules).where(eq(merchantRules.merchantKey, key))
  return { ok: true }
})
