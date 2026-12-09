import { and, eq, isNull, sql } from 'drizzle-orm'
import { dueAlerts, elapsedPercent, type AlertRule } from '../../shared/utils/alerts'
import { periodStart, savingsStatus, spendStatus } from '../../shared/utils/budget'
import { useDB } from '../db'
import { alertRules, alertsSent, allocations, buckets, entries } from '../db/schema'
import { todayInToronto } from './ledger'
import { pushConfigured, sendPush, type PushMessage } from './push'

type Bucket = typeof buckets.$inferSelect

// first key of the advisory lock that serialises alert checks; the second is the bucket id
const ALERT_LOCK = 7_301

/** Where one bucket stands today, in the terms alerts use. */
async function standing(bucket: Bucket, today: string) {
  const db = useDB()
  const [amounts, history] = await Promise.all([
    db.select().from(allocations).where(eq(allocations.bucketId, bucket.id)),
    db.select().from(entries).where(and(eq(entries.bucketId, bucket.id), isNull(entries.deletedAt))),
  ])
  if (bucket.kind === 'savings') {
    const s = savingsStatus(amounts, history, today)
    // unrounded, so 49.6% does not count as 50%
    return { period: 'yearly' as const, usedPercent: s.targetCents > 0 ? s.progressCents / s.targetCents * 100 : 0, elapsed: elapsedPercent('yearly', today),
      line: `${formatCents(s.progressCents)} of ${formatCents(s.targetCents)} saved`, hasBudget: s.targetCents > 0 }
  }
  const s = spendStatus(bucket.period!, bucket.startsOn, amounts, history, today)
  // percent is null when nothing is available: any spending then counts as over the limit
  const usedPercent = s.availableCents > 0 ? s.spentCents / s.availableCents * 100 : (s.spentCents > 0 ? 1_000_000 : 0)
  return { period: bucket.period!, usedPercent, elapsed: elapsedPercent(bucket.period!, today),
    line: `${formatCents(s.spentCents)} of ${formatCents(s.availableCents)} used`, hasBudget: s.availableCents > 0 || s.spentCents > 0 }
}

function wording(bucket: Bucket, rule: AlertRule, st: Awaited<ReturnType<typeof standing>>): PushMessage {
  const elapsed = Math.round(st.elapsed)
  const used = st.usedPercent >= 1_000_000 ? 'over budget' : `${Math.round(st.usedPercent)}%`
  const body = `${st.line} · ${elapsed}% of the ${st.period === 'yearly' ? 'year' : 'month'} gone`
  const title = {
    threshold: `${bucket.name}: ${rule.percent >= 100 ? 'budget reached' : `${rule.percent}% used`}`,
    pace: `${bucket.name}: spending ahead of pace (${used})`,
    milestone: `${bucket.name}: ${rule.percent >= 100 ? 'target reached' : `${rule.percent}% of the target`}`,
    behind: `${bucket.name}: saving behind pace (${used})`,
  }[rule.kind]
  return { title, body, tag: `${bucket.id}-${rule.kind}` }
}

/**
 * Sends any alerts now due, for one bucket or all. An alert counts as sent only once a device accepted it,
 * so one that fires before alerts are enabled arrives when they are. Safe to run as often as you like.
 */
export async function evaluateAlerts(onlyBucketId?: number) {
  const db = useDB()
  const log = getLogger('alerts')
  const today = todayInToronto()
  const rows = await db.select().from(buckets).where(and(isNull(buckets.archivedAt), eq(buckets.isFallback, false)))
  for (const bucket of rows.filter(b => !onlyBucketId || b.id === onlyBucketId)) {
    // One check per bucket at a time (the daily run and a new entry can overlap), so nothing is sent twice.
    // The lock is held while sending, which push.ts bounds with a timeout.
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${ALERT_LOCK}, ${bucket.id}::int)`)
      const rules = await tx.select().from(alertRules).where(and(eq(alertRules.bucketId, bucket.id), eq(alertRules.enabled, true)))
      if (!rules.length) return
      const start = periodStart(bucket.period!, today)
      const sent = new Set((await tx.select({ ruleId: alertsSent.ruleId }).from(alertsSent)
        .innerJoin(alertRules, eq(alertRules.id, alertsSent.ruleId))
        .where(and(eq(alertRules.bucketId, bucket.id), eq(alertsSent.periodStart, start)))).map(r => r.ruleId))
      const st = await standing(bucket, today)
      if (!st.hasBudget) return
      const { fire, mark } = dueAlerts(rules, sent, st.usedPercent, st.elapsed)

      const delivered = new Set<number>()
      for (const rule of fire) if (await sendPush(wording(bucket, rule, st)) > 0) delivered.add(rule.id)
      // record what was handled; lower thresholds that were skipped over go with the one that was sent
      const handled = mark.filter(id => !fire.some(f => f.id === id) || delivered.has(id))
      const skippedAll = fire.length > 0 && delivered.size === 0
      const toRecord = skippedAll ? [] : handled
      if (toRecord.length) await tx.insert(alertsSent).values(toRecord.map(ruleId => ({ ruleId, periodStart: start }))).onConflictDoNothing()
      if (fire.length) log.info('alerts.sent', { bucketId: bucket.id, fired: fire.map(f => f.id), delivered: [...delivered], configured: pushConfigured() })
    })
  }
}

/** One notification with every bucket's standing. */
export async function weeklySummary(): Promise<PushMessage> {
  const db = useDB()
  const today = todayInToronto()
  const rows = await db.select().from(buckets).where(and(isNull(buckets.archivedAt), eq(buckets.isFallback, false))).orderBy(buckets.id)
  const lines: string[] = []
  for (const bucket of rows) {
    const st = await standing(bucket, today)
    lines.push(`${bucket.name}: ${st.line}`)
  }
  return { title: 'Squirrel: this week', body: lines.join('\n') || 'No buckets yet.', tag: 'weekly-summary' }
}

/** Called after an entry is saved. A failure here must never undo or hide the entry. */
export async function alertsAfterEntry(bucketId: number) {
  try {
    await evaluateAlerts(bucketId)
  }
  catch (err) {
    getLogger('alerts').error('alerts.failed', { bucketId, reason: String((err as Error)?.message ?? err).slice(0, 300) })
  }
}
