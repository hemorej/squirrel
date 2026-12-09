const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** '2026-12-08' → 'Dec 8' */
export const shortDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`
/** Whole dollars when exact, else cents: $1,240 / $19.99 */
export const dollars = (cents: number) => (cents % 100 === 0 ? formatCents(cents).replace('.00', '') : formatCents(cents))
/** Refunds and withdrawals show a minus, savings a plus. */
export const signedAmount = (type: string, cents: number) =>
  type === 'refund' || type === 'withdrawal' ? `−${formatCents(cents)}` : type === 'contribution' ? `+${formatCents(cents)}` : formatCents(cents)
export const typeLabel: Record<string, { label: string, icon: string }> = {
  expense: { label: 'Spend', icon: 'i-heroicons-banknotes' },
  refund: { label: 'Refund', icon: 'i-heroicons-arrow-uturn-left' },
  contribution: { label: 'Saving', icon: 'i-heroicons-arrow-up-tray' },
  withdrawal: { label: 'Withdrawal', icon: 'i-heroicons-arrow-down-tray' },
}
