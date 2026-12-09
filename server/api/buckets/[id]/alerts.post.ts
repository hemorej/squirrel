import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { alertRuleProblem } from '../../../../shared/utils/alertRules'
import { useDB } from '../../../db'
import { alertRules, buckets } from '../../../db/schema'

const Body = z.object({ kind: z.enum(['threshold', 'pace', 'milestone', 'behind']), percent: z.number() })

/** Adds an alert to a bucket. Alerts already crossed this period go out at the next check. */
export default defineEventHandler(async (event) => {
  const bucketId = idParam(event)
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw badRequest('Check the fields and try again.')
  const db = useDB()
  const [bucket] = await db.select().from(buckets).where(eq(buckets.id, bucketId))
  if (!bucket || bucket.isFallback) throw badRequest('That bucket cannot have alerts.')
  const problem = alertRuleProblem(bucket.kind, body.data.kind, body.data.percent)
  if (problem) throw badRequest(problem)
  const [row] = await db.insert(alertRules).values({ bucketId, ...body.data }).onConflictDoNothing().returning({ id: alertRules.id })
  if (!row) throw createError({ statusCode: 409, statusMessage: 'That alert already exists.' })
  getLogger('alerts').info('alerts.rule_added', { requestId: event.context.requestId, bucketId, ruleId: row.id })
  return { id: row.id }
})
