// Pure budget arithmetic (SPEC.md section 2). Dates are 'YYYY-MM-DD' strings, money is integer cents.
export interface Allocation { effectiveFrom: string, amountCents: number }
export interface EntryAmount { type: 'expense' | 'refund' | 'contribution' | 'withdrawal', amountCents: number, occurredOn: string }

export const signed = (e: EntryAmount) => (e.type === 'refund' || e.type === 'withdrawal' ? -e.amountCents : e.amountCents)
const sum = (entries: EntryAmount[]) => entries.reduce((total, e) => total + signed(e), 0)

/** The amount in effect for the period starting on `periodStart`. */
export function allocationFor(allocations: Allocation[], periodStart: string): number {
  const inEffect = allocations
    .filter(a => a.effectiveFrom <= periodStart)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
  return inEffect?.amountCents ?? 0
}

/** Status of the month or year containing `on`. Nothing carries across January 1. */
export function spendStatus(period: 'monthly' | 'yearly', startsOn: string, allocations: Allocation[], entries: EntryAmount[], on: string) {
  const year = on.slice(0, 4)
  const inYear = entries.filter(e => e.occurredOn.startsWith(year))
  let spentCents: number
  let availableCents: number

  if (period === 'yearly') {
    spentCents = sum(inYear)
    availableCents = allocationFor(allocations, `${year}-01-01`)
  }
  else {
    const month = Number(on.slice(5, 7))
    const first = startsOn.startsWith(year) ? Number(startsOn.slice(5, 7)) : 1
    const key = `${year}-${on.slice(5, 7)}`
    spentCents = sum(inYear.filter(e => e.occurredOn.startsWith(key)))
    availableCents = allocationFor(allocations, `${key}-01`)
    for (let m = first; m < month; m++) {
      const earlier = `${year}-${String(m).padStart(2, '0')}`
      availableCents += allocationFor(allocations, `${earlier}-01`) - sum(inYear.filter(e => e.occurredOn.startsWith(earlier)))
    }
  }

  const percent = availableCents > 0 ? Math.round(spentCents / availableCents * 100) : null
  return { spentCents, availableCents, percent }
}

/**
 * Savings: progress towards this year's target, plus everything saved so far.
 * `otherCents` is the net saved outside the entries given, so callers can pass one year and a total.
 */
export function savingsStatus(allocations: Allocation[], entries: EntryAmount[], on: string, otherCents = 0) {
  const year = on.slice(0, 4)
  const progressCents = sum(entries.filter(e => e.occurredOn.startsWith(year)))
  const targetCents = allocationFor(allocations, `${year}-01-01`)
  const percent = targetCents > 0 ? Math.round(progressCents / targetCents * 100) : null
  return { progressCents, targetCents, totalCents: otherCents + sum(entries), percent }
}

/** First day of the month or year containing `on`; a budget change takes effect from here. */
export const periodStart = (period: 'monthly' | 'yearly', on: string) =>
  period === 'yearly' ? `${on.slice(0, 4)}-01-01` : `${on.slice(0, 7)}-01`
