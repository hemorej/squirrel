// Pure alert rules (SPEC.md section 2, "Alerts"). No database, no clock: callers pass everything in.
export interface AlertRule { id: number, kind: 'threshold' | 'pace' | 'milestone' | 'behind', percent: number }

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Share of the month or year that has passed, counting `on` itself, as a percentage. */
export function elapsedPercent(period: 'monthly' | 'yearly', on: string): number {
  const year = Number(on.slice(0, 4))
  const month = Number(on.slice(5, 7))
  const day = Number(on.slice(8, 10))
  if (period === 'monthly') return day / daysInMonth(year, month) * 100
  let dayOfYear = day
  for (let m = 1; m < month; m++) dayOfYear += daysInMonth(year, m)
  return dayOfYear / (daysInMonth(year, 2) === 29 ? 366 : 365) * 100
}

/**
 * Which alerts to send now. `usedPercent` is spend used or savings progress, `elapsed` the share of the period gone.
 * `fire` is what to send; `mark` is every rule to record as sent. If one change crosses several
 * thresholds only the highest is sent, and the lower ones are recorded so they never fire later.
 */
export function dueAlerts(rules: AlertRule[], sent: ReadonlySet<number>, usedPercent: number, elapsed: number) {
  const fire: AlertRule[] = []
  const mark = new Set<number>()

  for (const group of [['threshold'], ['milestone']] as const) {
    const crossed = rules.filter(r => group.includes(r.kind as never) && r.percent <= usedPercent)
    const highest = crossed.sort((a, b) => b.percent - a.percent)[0]
    if (!highest) continue
    if (!sent.has(highest.id)) fire.push(highest)
    for (const r of crossed) if (!sent.has(r.id)) mark.add(r.id)
  }
  for (const r of rules) {
    if (sent.has(r.id)) continue
    // points, not a ratio: 15 means "15 percentage points ahead of the calendar"
    if ((r.kind === 'pace' && usedPercent - elapsed >= r.percent) || (r.kind === 'behind' && elapsed - usedPercent > r.percent)) {
      fire.push(r)
      mark.add(r.id)
    }
  }
  return { fire, mark: [...mark] }
}

/** Wall-clock parts in the given zone, for "is it Sunday 18:00 yet". */
export function clockIn(timeZone: string, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(p => [p.type, p.value]))
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    sunday: parts.weekday === 'Sun',
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  }
}
