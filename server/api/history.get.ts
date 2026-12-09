import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { yearHistory } from '../../shared/utils/history'
import { useDB } from '../db'
import { allocations, buckets, entries } from '../db/schema'
import { byBucket, inYear, todayInToronto } from '../utils/ledger'

const Query = z.object({ year: z.coerce.number().int().min(2000).max(2100) })

/** Month-by-month totals for every bucket that has a budget or target. */
export default defineEventHandler(async (event) => {
  const query = Query.safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Bad year' })
  const { year } = query.data
  const db = useDB()
  const today = todayInToronto()
  const [bucketRows, allocRows, entryRows] = await Promise.all([
    db.select().from(buckets).where(eq(buckets.isFallback, false)).orderBy(buckets.id),
    db.select().from(allocations),
    // the chart covers one year, so earlier and later entries are not needed
    db.select().from(entries).where(inYear(year)),
  ])
  const [entriesOf, amountsOf] = [byBucket(entryRows), byBucket(allocRows)]
  return {
    year,
    buckets: bucketRows
      .map(b => ({ b, history: entriesOf.get(b.id) ?? [] }))
      // an archived bucket only matters for years in which it was used
      .filter(({ b, history }) => !b.archivedAt || history.length > 0)
      .map(({ b, history }) => ({
        id: b.id, name: b.name, kind: b.kind, period: b.period!,
        months: yearHistory(b.period!, amountsOf.get(b.id) ?? [], history, year, today),
      })),
  }
})
