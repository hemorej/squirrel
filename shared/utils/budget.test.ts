import { test } from 'node:test'
import assert from 'node:assert/strict'
import { periodStart, savingsStatus, spendStatus, type EntryAmount } from './budget.ts'

const e = (occurredOn: string, amountCents: number, type: EntryAmount['type'] = 'expense'): EntryAmount => ({ occurredOn, amountCents, type })
const monthly = [{ effectiveFrom: '2026-01-01', amountCents: 50_000 }]

test('monthly budgets carry unspent money forward within the year', () => {
  const s = spendStatus('monthly', '2026-02-01', monthly, [e('2026-02-10', 40_000), e('2026-03-05', 48_000)], '2026-03-20')
  assert.deepEqual(s, { spentCents: 48_000, availableCents: 60_000, percent: 80 })
})

test('overspending carries too, and nothing crosses January', () => {
  const entries = [e('2026-11-10', 200_000), e('2027-01-03', 1_000)]
  assert.equal(spendStatus('monthly', '2026-11-01', monthly, entries, '2026-12-01').percent, null)
  assert.deepEqual(spendStatus('monthly', '2026-11-01', monthly, entries, '2027-01-15'), { spentCents: 1_000, availableCents: 50_000, percent: 2 })
})

test('a budget change leaves earlier months alone', () => {
  const changed = [...monthly, { effectiveFrom: '2026-03-01', amountCents: 10_000 }]
  assert.equal(spendStatus('monthly', '2026-02-01', changed, [], '2026-03-20').availableCents, 60_000)
})

test('refunds reduce yearly spending', () => {
  const s = spendStatus('yearly', '2026-01-01', [{ effectiveFrom: '2026-01-01', amountCents: 100_000 }],
    [e('2026-03-01', 30_000), e('2026-04-01', 5_000, 'refund')], '2026-12-08')
  assert.deepEqual(s, { spentCents: 25_000, availableCents: 100_000, percent: 25 })
})

test('savings progress resets each year while the total keeps growing', () => {
  const entries = [e('2025-06-01', 20_000, 'contribution'), e('2026-12-01', 15_000, 'contribution'), e('2026-11-10', 5_000, 'withdrawal')]
  assert.deepEqual(savingsStatus([{ effectiveFrom: '2025-01-01', amountCents: 100_000 }], entries, '2026-12-08'),
    { progressCents: 10_000, targetCents: 100_000, totalCents: 30_000, percent: 10 })
})

test('a budget change starts with the current period', () => {
  assert.equal(periodStart('monthly', '2026-12-09'), '2026-12-01')
  assert.equal(periodStart('yearly', '2026-12-09'), '2026-01-01')
})

test('savings totals can start from an earlier sum', () => {
  const s = savingsStatus([{ effectiveFrom: '2026-01-01', amountCents: 100_000 }], [e('2026-03-01', 10_000, 'contribution')], '2026-12-08', 20_000)
  assert.deepEqual(s, { progressCents: 10_000, targetCents: 100_000, totalCents: 30_000, percent: 10 })
})
