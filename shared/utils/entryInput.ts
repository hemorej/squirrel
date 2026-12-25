/** "1,234.5" or "$20" -> cents; null if it is not a positive amount with at most two decimals. */
export function parseDollars(input: string): number | null {
  const m = input.replace(/[$,\s]/g, '').match(/^(\d{1,6})(?:\.(\d{1,2}))?$/)
  if (!m) return null
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return cents > 0 ? cents : null
}

/** Like parseDollars, but a typed zero is a valid budget or target. A blank field is not zero. */
export const parseBudgetDollars = (input: string): number | null =>
  /^0+(\.0{1,2})?$/.test(input.replace(/[$,\s]/g, '')) ? 0 : parseDollars(input)

export const typesFor = (kind: 'spend' | 'savings') =>
  kind === 'savings' ? ['contribution', 'withdrawal'] as const : ['expense', 'refund'] as const
