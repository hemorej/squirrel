import { allocationFor, periodStart, savingsStatus, signed, spendStatus } from '../../../shared/utils/budget'
import { useDB } from '../../db'
import { alertRules, allocations, buckets, entries, subcategories } from '../../db/schema'
import { byBucket, inYear, savedOutside, todayInToronto } from '../../utils/ledger'

/** Every bucket with its current amount and where it stands today. */
export default defineEventHandler(async () => {
  const db = useDB()
  const today = todayInToronto()
  const year = today.slice(0, 4)
  // statuses only look at this year; savings totals add what was saved in other years
  const [bucketRows, subRows, allocRows, entryRows, ruleRows, otherYears] = await Promise.all([
    db.select().from(buckets).orderBy(buckets.id),
    db.select().from(subcategories).orderBy(subcategories.id),
    db.select().from(allocations),
    db.select().from(entries).where(inYear(year)),
    db.select().from(alertRules).orderBy(alertRules.kind, alertRules.percent),
    savedOutside(year),
  ])
  const [subsOf, amountsOf, entriesOf, rulesOf] = [byBucket(subRows), byBucket(allocRows), byBucket(entryRows), byBucket(ruleRows)]
  const fallback = bucketRows.find(b => b.isFallback)
  return {
    today,
    /** Net spent this year in the fallback bucket, which has no budget to report against. */
    otherCents: (entriesOf.get(fallback?.id ?? 0) ?? []).reduce((t, e) => t + signed(e), 0),
    buckets: bucketRows.map((b) => {
      const amounts = amountsOf.get(b.id) ?? []
      const history = entriesOf.get(b.id) ?? []
      const base = {
        id: b.id, name: b.name, description: b.description, kind: b.kind, period: b.period,
        isFallback: b.isFallback, archived: !!b.archivedAt,
        alerts: (rulesOf.get(b.id) ?? []).map(r => ({ id: r.id, kind: r.kind, percent: r.percent, enabled: r.enabled })),
        subcategories: (subsOf.get(b.id) ?? [])
          .map(s => ({ id: s.id, name: s.name, description: s.description, archived: !!s.archivedAt })),
      }
      if (b.isFallback) return { ...base, amountCents: null, spend: null, savings: null }
      const amountCents = allocationFor(amounts, periodStart(b.period!, today))
      return b.kind === 'savings'
        ? { ...base, amountCents, spend: null, savings: savingsStatus(amounts, history, today, otherYears.get(b.id) ?? 0) }
        : { ...base, amountCents, spend: spendStatus(b.period!, b.startsOn, amounts, history, today), savings: null }
    }),
  }
})
