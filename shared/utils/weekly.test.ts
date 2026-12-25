import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysBefore, weekNet, weekPhrase, weekStart, weekSummaryBody, weeklySummaryDue } from './weekly.ts'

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

const b = (id: number, name: string, kind = 'spend') => ({ id, name, kind, line: '$10.00 of $100.00 used' })
const ea = (bucketId: number, type: 'expense' | 'refund' | 'contribution' | 'withdrawal', amountCents: number, occurredOn = '2026-12-16') => ({ bucketId, type, amountCents, occurredOn })

test('summary lists each bucket with its own week', () => {
  const body = weekSummaryBody([b(1, 'Food'), b(2, 'Fun'), b(3, 'Trip', 'savings')], [ea(1, 'expense', 2500), ea(3, 'contribution', 10000)], '2026-12-14', '2026-12-20')
  assert.equal(body, [
    'Food: $10.00 of $100.00 used · spent $25.00 this week',
    'Fun: $10.00 of $100.00 used · nothing new',
    'Trip: $10.00 of $100.00 used · saved $100.00 this week',
  ].join('\n'))
})

test('summary says so up top when the whole week is empty', () => {
  const body = weekSummaryBody([b(1, 'Food')], [], '2026-12-14', '2026-12-20')
  assert.equal(body, 'Nothing new this week.\nFood: $10.00 of $100.00 used · nothing new')
})

test('a week of only refunds or withdrawals is not shown as a negative spend', () => {
  assert.equal(weekPhrase('spend', -3000), 'refunded $30.00 this week')
  assert.equal(weekPhrase('savings', -5000), 'withdrew $50.00 this week')
})

test('activity outside the listed buckets is not reported as an empty week', () => {
  const body = weekSummaryBody([b(1, 'Food')], [ea(99, 'expense', 4000)], '2026-12-14', '2026-12-20')
  assert.equal(body, "This week's activity was outside these budgets.\nFood: $10.00 of $100.00 used · nothing new")
})

test('a summary missed on Sunday evening is still due on Monday, for the same week', () => {
  assert.equal(weeklySummaryDue('2026-12-20', 17), null)
  assert.equal(weeklySummaryDue('2026-12-20', 18), '2026-12-20')
  assert.equal(weeklySummaryDue('2026-12-21', 8), null)
  assert.equal(weeklySummaryDue('2026-12-21', 9), '2026-12-20')
  assert.equal(weeklySummaryDue('2026-12-22', 9), null)
  assert.equal(weeklySummaryDue('2024-01-01', 9), '2023-12-31')
})
