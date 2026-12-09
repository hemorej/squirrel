import { isNull } from 'drizzle-orm'
import { allocationFor, periodStart, savingsStatus, spendStatus } from '../../../shared/utils/budget'
import { useDB } from '../../db'
import { alertRules, allocations, buckets, entries, subcategories } from '../../db/schema'
import { todayInToronto } from '../../utils/ledger'

/** Every bucket with its current amount and where it stands today. */
export default defineEventHandler(async () => {
  const db = useDB()
  const today = todayInToronto()
  const [bucketRows, subRows, allocRows, entryRows, ruleRows] = await Promise.all([
    db.select().from(buckets).orderBy(buckets.id),
    db.select().from(subcategories).orderBy(subcategories.id),
    db.select().from(allocations),
    db.select().from(entries).where(isNull(entries.deletedAt)),
    db.select().from(alertRules).orderBy(alertRules.kind, alertRules.percent),
  ])
  return {
    today,
    buckets: bucketRows.map((b) => {
      const amounts = allocRows.filter(a => a.bucketId === b.id)
      const history = entryRows.filter(e => e.bucketId === b.id)
      const base = {
        id: b.id, name: b.name, description: b.description, kind: b.kind, period: b.period,
        isFallback: b.isFallback, archived: !!b.archivedAt,
        alerts: ruleRows.filter(r => r.bucketId === b.id).map(r => ({ id: r.id, kind: r.kind, percent: r.percent, enabled: r.enabled })),
        subcategories: subRows.filter(s => s.bucketId === b.id)
          .map(s => ({ id: s.id, name: s.name, description: s.description, archived: !!s.archivedAt })),
      }
      if (b.isFallback) return { ...base, amountCents: null, spend: null, savings: null }
      const amountCents = allocationFor(amounts, periodStart(b.period!, today))
      return b.kind === 'savings'
        ? { ...base, amountCents, spend: null, savings: savingsStatus(amounts, history, today) }
        : { ...base, amountCents, spend: spendStatus(b.period!, b.startsOn, amounts, history, today), savings: null }
    }),
  }
})
