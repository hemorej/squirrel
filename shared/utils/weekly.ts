import { formatCents } from './money.ts'
import { signed, type EntryAmount } from './budget.ts'

/** The date `days` before `on` ('YYYY-MM-DD'). */
export function daysBefore(on: string, days: number): string {
  const d = new Date(`${on}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/** The week ending on `today`: seven days, today included. */
export const weekStart = (today: string) => daysBefore(today, 6)

/**
 * The Sunday whose summary should have gone out by now, or null if none is due. It is due from Sunday 18:00,
 * and if that was missed, on Monday from 09:00.
 */
export function weeklySummaryDue(date: string, hour: number): string | null {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  if (weekday === 0 && hour >= 18) return date
  if (weekday === 1 && hour >= 9) return daysBefore(date, 1)
  return null
}

/**
 * What one bucket took in over the week: the net amount in cents (refunds and withdrawals count against it),
 * or null when nothing was added, so the notification can say so instead of showing $0.
 */
export function weekNet(entries: EntryAmount[], from: string, to: string): number | null {
  const inWeek = entries.filter(e => e.occurredOn >= from && e.occurredOn <= to)
  if (!inWeek.length) return null
  return inWeek.reduce((total, e) => total + signed(e), 0)
}

export type WeekEntry = EntryAmount & { bucketId: number }

/** What the week added to one bucket in words; a negative net means refunds or withdrawals outweighed the rest. */
export function weekPhrase(kind: string, net: number | null): string {
  if (net === null) return 'nothing new'
  const savings = kind === 'savings'
  if (net < 0) return `${savings ? 'withdrew' : 'refunded'} ${formatCents(-net)} this week`
  return `${savings ? 'saved' : 'spent'} ${formatCents(net)} this week`
}

export interface WeekStanding { name: string, kind: string, period: 'monthly' | 'yearly', usedPercent: number, elapsed: number, budgeted: boolean, overdrawn: boolean }

/** The bucket's pace: how much is used against how much of the month or year has gone. */
export function paceLine(st: Pick<WeekStanding, 'kind' | 'period' | 'usedPercent' | 'elapsed' | 'overdrawn'>): string {
  const used = st.overdrawn ? 'over budget' : `${Math.max(0, Math.round(st.usedPercent))}% ${st.kind === 'savings' ? 'of target' : 'used'}`
  return `${used} (${st.period === 'yearly' ? 'year' : 'month'}: ${Math.round(st.elapsed)}%)`
}

/** One bucket's notification: what the week added, then its pace (left out when no amount is set). */
export function weekNotification(st: WeekStanding, net: number | null, bucketId: number): { title: string, body: string, tag: string } {
  const week = weekPhrase(st.kind, net)
  // a tag per bucket, or each notification would replace the one before it
  return { title: st.name, body: st.budgeted ? `${week} · ${paceLine(st)}` : week, tag: `weekly-summary-${bucketId}` }
}

export type WeekMessage = ReturnType<typeof weekNotification>

/**
 * Every notification for the week: one per budget, then one for each other bucket (the fallback, or archived)
 * that had activity, under its own name and kind, so savings are never reported as spending.
 */
export function weekMessages(
  budgets: (WeekStanding & { id: number })[], others: { id: number, name: string, kind: string }[], recent: WeekEntry[], from: string, to: string,
): WeekMessage[] {
  const net = (id: number) => weekNet(recent.filter(e => e.bucketId === id), from, to)
  return [
    ...budgets.map(b => weekNotification(b, net(b.id), b.id)),
    ...others.filter(b => net(b.id) !== null).map(b => ({ title: b.name, body: weekPhrase(b.kind, net(b.id)), tag: `weekly-summary-${b.id}` })),
  ]
}
