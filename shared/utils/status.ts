// Bucket status words, icons and tones (design handoff: docs/02, 05, 06). Pure, so it can be tested.
export type Tone = 'leaf' | 'pumpkin' | 'tomato' | 'lake' | 'neutral'
export interface Status { key: string, label: string, icon: string, tone: Tone, overspent: boolean }

/** Pace-warning margin in percentage points (design suggests 10). */
export const PACE_MARGIN = 10

const S = (key: string, label: string, icon: string, tone: Tone, overspent = false): Status => ({ key, label, icon, tone, overspent })

/** `percent` is null when nothing is available. `spentCents` > 0 with no budget is overspent. */
export function spendState(percent: number | null, spentCents: number, availableCents: number): Status {
  const over = availableCents <= 0 ? spentCents > 0 : spentCents > availableCents
  if (over) return S('overspent', 'Overspent', 'i-heroicons-x-circle-solid', 'tomato', true)
  if ((percent ?? 0) >= 80) return S('heads-up', 'Heads up: 80% used', 'i-heroicons-exclamation-triangle-solid', 'pumpkin')
  if ((percent ?? 0) >= 50) return S('half', 'Half used', 'i-heroicons-clock-solid', 'lake')
  return S('plenty', 'Plenty left', 'i-heroicons-check-circle-solid', 'leaf')
}

/** Spend pace: ahead of pace when used% exceeds the elapsed share by more than the margin. */
export function spendPace(percent: number | null, elapsed: number): Status | null {
  if (percent === null) return null
  return percent > elapsed + PACE_MARGIN
    ? S('ahead', 'Ahead of pace', 'i-heroicons-forward-solid', 'pumpkin')
    : S('under', 'Under pace', 'i-heroicons-check-badge-solid', 'leaf')
}

export function savingsState(progressCents: number, targetCents: number, elapsed: number): Status {
  if (targetCents > 0 && progressCents >= targetCents) return S('reached', 'Target reached', 'i-heroicons-trophy-solid', 'leaf')
  const expected = Math.round(targetCents * elapsed / 100)
  if (progressCents + targetCents * PACE_MARGIN / 100 < expected) return S('behind', 'Behind pace', 'i-heroicons-arrow-trending-down-solid', 'pumpkin')
  if (progressCents > expected + targetCents * PACE_MARGIN / 100) return S('ahead-save', 'Ahead of pace', 'i-heroicons-forward-solid', 'leaf')
  return S('on-pace', 'On pace', 'i-heroicons-check-badge-solid', 'leaf')
}

export const NO_BUDGET = S('none', 'No budget', 'i-heroicons-minus-circle-solid', 'neutral')
