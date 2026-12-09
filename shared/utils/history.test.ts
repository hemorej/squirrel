import { test } from 'node:test'
import assert from 'node:assert/strict'
import { yearHistory } from './history.ts'

const yearly = [{ effectiveFrom: '2026-01-01', amountCents: 120_000 }]

test('yearly history accumulates, nets refunds and stops at the current month', () => {
  const h = yearHistory('yearly', yearly, [
    { type: 'expense', amountCents: 30_000, occurredOn: '2026-02-03' },
    { type: 'refund', amountCents: 5_000, occurredOn: '2026-03-03' },
  ], 2026, '2026-04-10')
  assert.deepEqual(h.map(m => m.cumulativeCents), [0, 30_000, 25_000, 25_000, null, null, null, null, null, null, null, null])
  assert.equal(h[5]!.paceCents, 60_000)
  assert.equal(h[11]!.paceCents, 120_000)
})

test('monthly pace follows each month\'s budget; past years are complete; future years are empty', () => {
  const monthly = [{ effectiveFrom: '2026-01-01', amountCents: 10_000 }, { effectiveFrom: '2026-03-01', amountCents: 20_000 }]
  assert.deepEqual(yearHistory('monthly', monthly, [], 2026, '2027-01-05').map(m => m.paceCents).slice(0, 4), [10_000, 20_000, 40_000, 60_000])
  assert.equal(yearHistory('monthly', monthly, [], 2026, '2027-01-05')[11]!.cumulativeCents, 0)
  assert.ok(yearHistory('yearly', yearly, [], 2027, '2026-12-01').every(m => m.cumulativeCents === null))
})
