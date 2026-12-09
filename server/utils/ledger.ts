import { and, eq, isNull } from 'drizzle-orm'
import { useDB } from '../db'
import { allocations, buckets, entries, merchantRules, subcategories } from '../db/schema'
import type { ParserContext } from '../parser/rules'

export const TIME_ZONE = 'America/Toronto'
export const todayInToronto = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

export async function loadParserContext() {
  const db = useDB()
  const [bucketRows, subRows, ruleRows] = await Promise.all([
    db.select().from(buckets).where(isNull(buckets.archivedAt)).orderBy(buckets.id),
    db.select().from(subcategories).where(isNull(subcategories.archivedAt)).orderBy(subcategories.id),
    db.select().from(merchantRules),
  ])
  const context: ParserContext = {
    today: todayInToronto(),
    timeZone: TIME_ZONE,
    buckets: bucketRows.map(b => ({
      name: b.name,
      kind: b.kind,
      description: b.description,
      isFallback: b.isFallback,
      subcategories: subRows.filter(s => s.bucketId === b.id).map(s => ({ name: s.name, description: s.description })),
    })),
    merchantRules: ruleRows.flatMap((r) => {
      const bucket = bucketRows.find(b => b.id === r.bucketId)
      if (!bucket) return []
      return [{ merchantKey: r.merchantKey, bucket: bucket.name, subcategory: subRows.find(s => s.id === r.subcategoryId)?.name ?? null }]
    }),
  }
  return { context, bucketRows, subRows }
}

/** One line saying what was recorded and where the bucket now stands. */
export async function describeEntry(entryId: number): Promise<string> {
  const db = useDB()
  const [row] = await db.select({ entry: entries, bucket: buckets, sub: subcategories.name }).from(entries)
    .innerJoin(buckets, eq(entries.bucketId, buckets.id))
    .leftJoin(subcategories, eq(entries.subcategoryId, subcategories.id))
    .where(eq(entries.id, entryId))
  const { entry, bucket, sub } = row!
  const kind = { expense: '', refund: ' refund', contribution: ' added', withdrawal: ' withdrawn' }[entry.type]
  const what = `${formatCents(entry.amountCents)}${kind} → ${bucket.name}${sub ? ` / ${sub}` : ''}`
    + ` · ${entry.occurredOn}${entry.merchant ? ` · ${entry.merchant}` : ''}`
  if (bucket.isFallback) return what

  const [amounts, history] = await Promise.all([
    db.select().from(allocations).where(eq(allocations.bucketId, bucket.id)),
    db.select().from(entries).where(and(eq(entries.bucketId, bucket.id), isNull(entries.deletedAt))),
  ])
  if (bucket.kind === 'savings') {
    const s = savingsStatus(amounts, history, entry.occurredOn)
    return `${what}\n${formatCents(s.progressCents)} of ${formatCents(s.targetCents)} for ${entry.occurredOn.slice(0, 4)} · ${formatCents(s.totalCents)} saved in total`
  }
  const s = spendStatus(bucket.period!, bucket.startsOn, amounts, history, entry.occurredOn)
  const label = entry.occurredOn.slice(0, bucket.period === 'yearly' ? 4 : 7)
  return `${what}\n${s.percent === null ? 'Overspent' : `${s.percent}% used`}: ${formatCents(s.spentCents)} of ${formatCents(s.availableCents)} (${label})`
}

/** Structured version of describeEntry, for the phone's "Stashed" card. */
export async function summarizeEntry(entryId: number) {
  const db = useDB()
  const [row] = await db.select({ entry: entries, bucket: buckets, sub: subcategories.name }).from(entries)
    .innerJoin(buckets, eq(entries.bucketId, buckets.id))
    .leftJoin(subcategories, eq(entries.subcategoryId, subcategories.id))
    .where(eq(entries.id, entryId))
  const { entry, bucket, sub } = row!
  const base = {
    type: entry.type, amountCents: entry.amountCents, merchant: entry.merchant, occurredOn: entry.occurredOn,
    bucket: bucket.name, subcategory: sub, kind: bucket.kind, period: bucket.period, isFallback: bucket.isFallback,
    spend: null as null | ReturnType<typeof spendStatus>, savings: null as null | ReturnType<typeof savingsStatus>,
  }
  if (bucket.isFallback) return base
  const [amounts, history] = await Promise.all([
    db.select().from(allocations).where(eq(allocations.bucketId, bucket.id)),
    db.select().from(entries).where(and(eq(entries.bucketId, bucket.id), isNull(entries.deletedAt))),
  ])
  return bucket.kind === 'savings'
    ? { ...base, savings: savingsStatus(amounts, history, entry.occurredOn) }
    : { ...base, spend: spendStatus(bucket.period!, bucket.startsOn, amounts, history, entry.occurredOn) }
}
