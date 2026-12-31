import { and, eq, gte, isNull, lte } from 'drizzle-orm'
import { dueAlerts, elapsedPercent, type AlertRule } from '../../shared/utils/alerts'
import { allocationFor, periodStart, savingsStatus, spendStatus } from '../../shared/utils/budget'
import { weekMessages, weekStart } from '../../shared/utils/weekly'
import { useDB } from '../db'
import { alertRules, alertsSent, buckets, entries } from '../db/schema'
import { loadBucketYear, todayInToronto } from './ledger'
import { pushConfigured, sendPush, type PushMessage } from './push'

type Bucket = typeof buckets.$inferSelect

/** Where one bucket stands today, in the terms alerts use. */
async function standing(bucket: Bucket, today: string) {
  const { amounts, history, otherYearsCents } = await loadBucketYear(bucket, today.slice(0, 4))
  if (bucket.kind === 'savings') {
    const s = savingsStatus(amounts, history, today, otherYearsCents)
    // unrounded, so 49.6% does not count as 50%; multiplying first keeps an exact 58% from becoming 57.99…
    return { period: 'yearly' as const, usedPercent: s.targetCents > 0 ? s.progressCents * 100 / s.targetCents : 0, elapsed: elapsedPercent('yearly', today),
      line: `${formatCents(s.progressCents)} of ${formatCents(s.targetCents)} saved`, hasBudget: s.targetCents > 0, budgeted: s.targetCents > 0, overdrawn: false }
  }
  const s = spendStatus(bucket.period!, bucket.startsOn, amounts, history, today)
  // percent is null when nothing is available: any spending then counts as over the limit
  const usedPercent = s.availableCents > 0 ? s.spentCents * 100 / s.availableCents : (s.spentCents > 0 ? 1_000_000 : 0)
  // unlike hasBudget, spending alone does not count: a budget created without an amount has nothing to be over
  const budgeted = s.availableCents > 0 || allocationFor(amounts, periodStart(bucket.period!, today)) > 0
  return { period: bucket.period!, usedPercent, elapsed: elapsedPercent(bucket.period!, today),
    line: `${formatCents(s.spentCents)} of ${formatCents(s.availableCents)} used`, hasBudget: s.availableCents > 0 || s.spentCents > 0, budgeted,
    // earlier months can use up this one's budget before anything is spent, which no percentage can express
    overdrawn: s.availableCents <= 0 && s.spentCents > s.availableCents }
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

let queue: Promise<unknown> = Promise.resolve()

/**
 * Sends any alerts now due, for one bucket or all. An alert counts as sent only once a device accepted it,
 * so one that fires before alerts are enabled arrives when they are. Safe to run as often as you like.
 * Throws, after checking every bucket, if a send failed and should be retried.
 */
export function evaluateAlerts(onlyBucketId?: number) {
  // One check at a time (the daily run and a new entry can overlap), so nothing is sent twice.
  // One server process runs everything, so an in-memory queue is enough and holds no database connection.
  const run = queue.then(() => checkAlerts(onlyBucketId))
  queue = run.catch(() => {})
  return run
}

async function checkAlerts(onlyBucketId?: number) {
  const db = useDB()
  const log = getLogger('alerts')
  const today = todayInToronto()
  const rows = await db.select().from(buckets).where(and(isNull(buckets.archivedAt), eq(buckets.isFallback, false)))
  let undelivered = 0
  for (const bucket of rows.filter(b => !onlyBucketId || b.id === onlyBucketId)) {
    const rules = await db.select().from(alertRules).where(and(eq(alertRules.bucketId, bucket.id), eq(alertRules.enabled, true)))
    if (!rules.length) continue
    const start = periodStart(bucket.period!, today)
    const sent = new Set((await db.select({ ruleId: alertsSent.ruleId }).from(alertsSent)
      .innerJoin(alertRules, eq(alertRules.id, alertsSent.ruleId))
      .where(and(eq(alertRules.bucketId, bucket.id), eq(alertsSent.periodStart, start)))).map(r => r.ruleId))
    const st = await standing(bucket, today)
    if (!st.hasBudget) continue
    const { fire, mark } = dueAlerts(rules, sent, st.usedPercent, st.elapsed)

    const delivered = new Set<number>()
    for (const rule of fire) {
      const result = await sendPush(wording(bucket, rule, st))
      if (result.delivered) delivered.add(rule.id)
      else if (result.failed) undelivered++
    }
    // record what was handled; lower thresholds that were skipped over go with the one that was sent
    const handled = mark.filter(id => !fire.some(f => f.id === id) || delivered.has(id))
    const skippedAll = fire.length > 0 && delivered.size === 0
    const toRecord = skippedAll ? [] : handled
    if (toRecord.length) await db.insert(alertsSent).values(toRecord.map(ruleId => ({ ruleId, periodStart: start }))).onConflictDoNothing()
    if (fire.length) log.info('alerts.sent', { bucketId: bucket.id, fired: fire.map(f => f.id), delivered: [...delivered], configured: pushConfigured() })
  }
  if (undelivered) throw new Error(`${undelivered} alert(s) could not be delivered`)
}

/** One notification per budget: what the week ending on `today` added to it, and its pace so far. */
export async function weeklySummary(today = todayInToronto()): Promise<PushMessage[]> {
  const db = useDB()
  const from = weekStart(today)
  const rows = await db.select().from(buckets).orderBy(buckets.id)
  const listed = rows.filter(b => !b.archivedAt && !b.isFallback)
  // a week can straddle New Year, so read it by date rather than from the bucket's year
  const recent = await db.select().from(entries)
    .where(and(isNull(entries.deletedAt), gte(entries.occurredOn, from), lte(entries.occurredOn, today)))
  const standings = await Promise.all(listed.map(async b => ({ id: b.id, name: b.name, kind: b.kind, ...await standing(b, today) })))
  const messages = weekMessages(standings, rows.filter(b => !listed.includes(b)), recent, from, today)
  return messages.length ? messages : [{ title: 'Squirrel: this week', body: 'No budgets yet.', tag: 'weekly-summary' }]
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
