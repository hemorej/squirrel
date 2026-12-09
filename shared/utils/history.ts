import { allocationFor, type Allocation, type EntryAmount } from './budget.ts'

export interface MonthPoint { month: number, netCents: number, cumulativeCents: number | null, paceCents: number }

/**
 * Month-by-month totals for one bucket. `cumulativeCents` stops after the current month (null).
 * `paceCents` is what an even pace would have reached by the end of each month.
 */
export function yearHistory(period: 'monthly' | 'yearly', allocations: Allocation[], entries: EntryAmount[], year: number, today: string): MonthPoint[] {
  const todayYear = Number(today.slice(0, 4))
  const lastMonth = year < todayYear ? 12 : year > todayYear ? 0 : Number(today.slice(5, 7))
  let running = 0
  let pace = 0
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1
    const key = `${year}-${String(month).padStart(2, '0')}`
    const netCents = entries
      .filter(e => e.occurredOn.startsWith(key))
      .reduce((total, e) => total + (e.type === 'refund' || e.type === 'withdrawal' ? -e.amountCents : e.amountCents), 0)
    running += netCents
    pace = period === 'monthly'
      ? pace + allocationFor(allocations, `${key}-01`)
      : Math.round(allocationFor(allocations, `${year}-01-01`) * month / 12)
    return { month, netCents, cumulativeCents: month <= lastMonth ? running : null, paceCents: pace }
  })
}
