import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysBefore, weekNet, weekStart } from './weekly.ts'

const e = (type: 'expense' | 'refund' | 'contribution' | 'withdrawal', amountCents: number, occurredOn: string) => ({ type, amountCents, occurredOn })

test('the week is seven days ending today, across month and year ends', () => {
  assert.equal(weekStart('2026-12-20'), '2026-12-14')
  assert.equal(weekStart('2027-01-03'), '2026-12-28')
  assert.equal(daysBefore('2026-03-02', 2), '2026-02-28')
})

test('weekNet counts only the week, with refunds taken off', () => {
  const entries = [e('expense', 5000, '2026-12-14'), e('expense', 2000, '2026-12-20'), e('refund', 500, '2026-12-16'), e('expense', 9999, '2026-12-13')]
  assert.equal(weekNet(entries, '2026-12-14', '2026-12-20'), 6500)
})

test('weekNet is null when nothing was added, not zero', () => {
  assert.equal(weekNet([e('expense', 100, '2026-12-01')], '2026-12-14', '2026-12-20'), null)
  assert.equal(weekNet([], '2026-12-14', '2026-12-20'), null)
})
