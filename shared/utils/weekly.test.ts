import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysBefore, weekNet, paceLine, weekNotification, weekPhrase, weekStart, weeklySummaryDue } from './weekly.ts'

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

const st = (over = {}) => ({ name: 'Food', kind: 'spend', period: 'monthly' as const, usedPercent: 52.4, elapsed: 45.2, hasBudget: true, ...over })

test('a notification gives what the week added, then the pace', () => {
  assert.deepEqual(weekNotification(st(), 8615, 7), { title: 'Food', body: 'spent $86.15 this week · 52% used · 45% of the month gone', tag: 'weekly-summary-7' })
  assert.equal(weekNotification(st({ kind: 'savings', period: 'yearly', usedPercent: 40, elapsed: 99.7 }), 15000, 3).body,
    'saved $150.00 this week · 40% of target · 100% of the year gone')
})

test('a budget with nothing new says so rather than $0', () => {
  assert.equal(weekNotification(st(), null, 7).body, 'nothing new · 52% used · 45% of the month gone')
})

test('each budget gets its own tag so notifications do not replace each other', () => {
  assert.notEqual(weekNotification(st(), null, 1).tag, weekNotification(st(), null, 2).tag)
})

test('pace reads over budget when spending has no budget behind it, and skips pace when there is no budget', () => {
  assert.equal(paceLine({ kind: 'spend', period: 'monthly', usedPercent: 1_000_000, elapsed: 10 }), 'over budget · 10% of the month gone')
  assert.equal(weekNotification(st({ hasBudget: false }), null, 7).body, 'nothing new')
})

test('a week of only refunds or withdrawals is not shown as a negative spend', () => {
  assert.equal(weekPhrase('spend', -3000), 'refunded $30.00 this week')
  assert.equal(weekPhrase('savings', -5000), 'withdrew $50.00 this week')
})

test('a summary missed on Sunday evening is still due on Monday, for the same week', () => {
  assert.equal(weeklySummaryDue('2026-12-20', 17), null)
  assert.equal(weeklySummaryDue('2026-12-20', 18), '2026-12-20')
  assert.equal(weeklySummaryDue('2026-12-21', 8), null)
  assert.equal(weeklySummaryDue('2026-12-21', 9), '2026-12-20')
  assert.equal(weeklySummaryDue('2026-12-22', 9), null)
  assert.equal(weeklySummaryDue('2024-01-01', 9), '2023-12-31')
})
