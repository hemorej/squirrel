import type { EntryAmount } from './budget'

/** The date `days` before `on` ('YYYY-MM-DD'). */
export function daysBefore(on: string, days: number): string {
  const d = new Date(`${on}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/** The week ending on `today`: seven days, today included. */
export const weekStart = (today: string) => daysBefore(today, 6)

/**
 * What one bucket took in over the week: the net amount in cents (refunds and withdrawals count against it),
 * or null when nothing was added, so the notification can say so instead of showing $0.
 */
export function weekNet(entries: EntryAmount[], from: string, to: string): number | null {
  const inWeek = entries.filter(e => e.occurredOn >= from && e.occurredOn <= to)
  if (!inWeek.length) return null
  return inWeek.reduce((total, e) => total + (e.type === 'refund' || e.type === 'withdrawal' ? -e.amountCents : e.amountCents), 0)
}
