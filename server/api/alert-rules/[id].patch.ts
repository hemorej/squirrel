import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { alertRuleProblem } from '../../../shared/utils/alertRules'
import { useDB } from '../../db'
import { alertRules, alertsSent, buckets } from '../../db/schema'

const Body = z.object({ percent: z.number().optional(), enabled: z.boolean().optional() })

/** Turn an alert on or off, or change its percentage. A changed percentage counts as a new alert for this period. */
export default defineEventHandler(async (event) => {
  const id = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const db = useDB()
  const [rule] = await db.select().from(alertRules).where(eq(alertRules.id, id))
  if (!rule) throw createError({ statusCode: 404, statusMessage: 'No such alert.' })
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, rule.bucketId))
  const { percent, enabled } = body.data
  if (percent !== undefined && percent !== rule.percent) {
    const problem = alertRuleProblem(bucket!.kind, rule.kind, percent)
    if (problem) throw badRequest(problem)
    const [twin] = await db.select({ id: alertRules.id }).from(alertRules)
      .where(and(eq(alertRules.bucketId, rule.bucketId), eq(alertRules.kind, rule.kind), eq(alertRules.percent, percent), ne(alertRules.id, id)))
    if (twin) throw createError({ statusCode: 409, statusMessage: 'That alert already exists.' })
  }
  await db.transaction(async (tx) => {
    await tx.update(alertRules).set({ ...(percent === undefined ? {} : { percent }), ...(enabled === undefined ? {} : { enabled }) }).where(eq(alertRules.id, id))
    if (percent !== undefined && percent !== rule.percent) await tx.delete(alertsSent).where(eq(alertsSent.ruleId, id))
  })
  return { ok: true }
})
