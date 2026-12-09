// Which alerts a bucket can have, and how large their percentages may be (SPEC.md section 2, "Alerts").
export type AlertKind = 'threshold' | 'pace' | 'milestone' | 'behind'

export const alertKindsFor = (bucketKind: 'spend' | 'savings'): readonly AlertKind[] =>
  bucketKind === 'spend' ? ['threshold', 'pace'] : ['milestone', 'behind']

export const alertKindLabel: Record<AlertKind, { label: string, hint: string }> = {
  threshold: { label: 'Threshold', hint: 'when this much of the available budget is used' },
  pace: { label: 'Pace', hint: 'when used % is this many points ahead of the calendar' },
  milestone: { label: 'Milestone', hint: 'when this much of the yearly target is saved' },
  behind: { label: 'Behind pace', hint: 'when savings are this many points behind the calendar' },
}

// Thresholds may go past 100 to warn about overspending; the others are shares of a target or of the period.
const MAX: Record<AlertKind, number> = { threshold: 200, pace: 100, milestone: 100, behind: 100 }

/** Returns what is wrong with the rule, or null when it is acceptable. */
export function alertRuleProblem(bucketKind: 'spend' | 'savings', kind: AlertKind, percent: number): string | null {
  if (!alertKindsFor(bucketKind).includes(kind)) return `${alertKindLabel[kind].label} alerts do not apply to ${bucketKind} buckets.`
  if (!Number.isInteger(percent) || percent < 1 || percent > MAX[kind]) return `Use a whole number from 1 to ${MAX[kind]}.`
  return null
}
