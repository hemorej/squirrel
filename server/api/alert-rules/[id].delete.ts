import { eq } from 'drizzle-orm'
import { useDB } from '../../db'
import { alertRules, alertsSent } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const id = idParam(event)
  const db = useDB()
  const [rule] = await db.select({ id: alertRules.id }).from(alertRules).where(eq(alertRules.id, id))
  if (!rule) throw createError({ statusCode: 404, statusMessage: 'No such alert.' })
  await db.transaction(async (tx) => {
    await tx.delete(alertsSent).where(eq(alertsSent.ruleId, id))
    await tx.delete(alertRules).where(eq(alertRules.id, id))
  })
  return { ok: true }
})
