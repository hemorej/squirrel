import { periodStart } from '../../shared/utils/budget'
import { alertRules, allocations, buckets } from '../db/schema'
import type { useDB } from '../db'
import { todayInToronto } from './ledger'

type Tx = Parameters<Parameters<ReturnType<typeof useDB>['transaction']>[0]>[0]

// The same starting alerts the first buckets got (SPEC.md section 3).
const defaultAlerts = {
  spend: [['threshold', 50], ['threshold', 80], ['threshold', 100], ['pace', 15]],
  savings: [['milestone', 50], ['milestone', 100], ['behind', 10]],
} as const

/** Creates a bucket with its first allocation and, unless asked not to, the starting alerts. Returns its id. */
export async function createBucket(
  tx: Tx,
  values: { name: string, description: string | null, kind: 'spend' | 'savings', period: 'monthly' | 'yearly' },
  amountCents: number,
  options: { alerts?: boolean } = {},
) {
  const startsOn = periodStart(values.period, todayInToronto())
  const [bucket] = await tx.insert(buckets).values({ ...values, startsOn }).returning({ id: buckets.id })
  await tx.insert(allocations).values({ bucketId: bucket!.id, effectiveFrom: startsOn, amountCents })
  if (options.alerts !== false) {
    await tx.insert(alertRules).values(defaultAlerts[values.kind].map(([kind, percent]) => ({ bucketId: bucket!.id, kind, percent })))
  }
  return bucket!.id
}
