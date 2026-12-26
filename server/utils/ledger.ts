import { and, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm'
import { useDB } from '../db'
import { allocations, buckets, entries, merchantRules, messages, subcategories } from '../db/schema'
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

/** Live entries dated in one calendar year, for the given buckets or all of them. */
export const inYear = (year: string | number, bucketIds?: number[]) => and(
  isNull(entries.deletedAt),
  gte(entries.occurredOn, `${year}-01-01`),
  lte(entries.occurredOn, `${year}-12-31`),
  bucketIds ? inArray(entries.bucketId, bucketIds) : undefined,
)

/** Net saved outside `year` (before and after), per bucket: what savingsStatus needs besides the year's own entries. */
export async function savedOutside(year: string | number, bucketIds?: number[]): Promise<Map<number, number>> {
  const rows = await useDB()
    .select({
      bucketId: entries.bucketId,
      net: sql<string>`sum(case when ${entries.type} in ('refund','withdrawal') then -${entries.amountCents} else ${entries.amountCents} end)`,
    })
    .from(entries)
    .where(and(isNull(entries.deletedAt), or(lt(entries.occurredOn, `${year}-01-01`), gt(entries.occurredOn, `${year}-12-31`)), bucketIds ? inArray(entries.bucketId, bucketIds) : undefined))
    .groupBy(entries.bucketId)
  return new Map(rows.map(r => [r.bucketId, Number(r.net)]))
}

/** Everything a bucket's status for one year needs, without reading other years' entries. */
export async function loadBucketYear(bucket: { id: number, kind: 'spend' | 'savings' }, year: string) {
  const db = useDB()
  const [amounts, history, others] = await Promise.all([
    db.select().from(allocations).where(eq(allocations.bucketId, bucket.id)),
    db.select().from(entries).where(and(eq(entries.bucketId, bucket.id), inYear(year))),
    bucket.kind === 'savings' ? savedOutside(year, [bucket.id]) : Promise.resolve(new Map<number, number>()),
  ])
  return { amounts, history, otherYearsCents: others.get(bucket.id) ?? 0 }
}

/** What was recorded and where the bucket now stands: one line for the reply, and the parts for the phone's "Stashed" card. */
export async function entryReport(entryId: number) {
  const db = useDB()
  const [row] = await db.select({ entry: entries, bucket: buckets, sub: subcategories.name, proposal: messages.proposal }).from(entries)
    .innerJoin(buckets, eq(entries.bucketId, buckets.id))
    .leftJoin(subcategories, eq(entries.subcategoryId, subcategories.id))
    .leftJoin(messages, eq(entries.messageId, messages.id))
    .where(eq(entries.id, entryId))
  const { entry, bucket, sub, proposal } = row!
  const kind = { expense: '', refund: ' refund', contribution: ' added', withdrawal: ' withdrawn' }[entry.type]
  const what = `${formatCents(entry.amountCents)}${kind} → ${bucket.name}${sub ? ` / ${sub}` : ''}`
    + ` · ${entry.occurredOn}${entry.merchant ? ` · ${entry.merchant}` : ''}`
  const base = {
    type: entry.type, amountCents: entry.amountCents, merchant: entry.merchant, occurredOn: entry.occurredOn,
    bucketId: bucket.id, subcategoryId: entry.subcategoryId, bucket: bucket.name, subcategory: sub, kind: bucket.kind, period: bucket.period, isFallback: bucket.isFallback,
    spend: null as null | ReturnType<typeof spendStatus>, savings: null as null | ReturnType<typeof savingsStatus>, noBudget: false,
  }
  if (bucket.isFallback) return { reply: what, summary: base }

  const year = entry.occurredOn.slice(0, 4)
  const { amounts, history, otherYearsCents } = await loadBucketYear(bucket, year)
  if (bucket.kind === 'savings') {
    const s = savingsStatus(amounts, history, entry.occurredOn, otherYearsCents)
    return {
      reply: `${what}\n${formatCents(s.progressCents)} of ${formatCents(s.targetCents)} for ${year} · ${formatCents(s.totalCents)} saved in total`,
      summary: { ...base, savings: s },
    }
  }
  // the entry that created its bucket: until a budget is set, showing it as "overspent" would only be noise
  if (proposal?.created && amounts.every(a => a.amountCents === 0)) return { reply: what, summary: { ...base, noBudget: true } }
  const s = spendStatus(bucket.period!, bucket.startsOn, amounts, history, entry.occurredOn)
  const label = entry.occurredOn.slice(0, bucket.period === 'yearly' ? 4 : 7)
  return {
    reply: `${what}\n${s.percent === null ? 'Overspent' : `${s.percent}% used`}: ${formatCents(s.spentCents)} of ${formatCents(s.availableCents)} (${label})`,
    summary: { ...base, spend: s },
  }
}

/** Groups rows by bucket id in one pass. */
export function byBucket<T extends { bucketId: number }>(rows: T[]): Map<number, T[]> {
  const map = new Map<number, T[]>()
  for (const r of rows) {
    const list = map.get(r.bucketId)
    if (list) list.push(r)
    else map.set(r.bucketId, [r])
  }
  return map
}
