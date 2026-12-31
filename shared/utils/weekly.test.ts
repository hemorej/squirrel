import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysBefore, weekNet, paceLine, weekMessages, weekNotification, weekPhrase, weekStart, weeklySummaryDue } from './weekly.ts'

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

const st = (over = {}) => ({ name: 'Food', kind: 'spend', period: 'monthly' as const, usedPercent: 52.4, elapsed: 45.2, budgeted: true, overdrawn: false, ...over })

test('a notification gives what the week added, then the pace', () => {
  assert.deepEqual(weekNotification(st(), 8615, 7), { title: 'Food', body: 'spent $86.15 this week · 52% used (month: 45%)', tag: 'weekly-summary-7' })
  assert.equal(weekNotification(st({ kind: 'savings', period: 'yearly', usedPercent: 40, elapsed: 99.7 }), 15000, 3).body,
    'saved $150.00 this week · 40% of target (year: 100%)')
})

test('a budget with nothing new says so rather than $0', () => {
  assert.equal(weekNotification(st(), null, 7).body, 'nothing new · 52% used (month: 45%)')
})

test('each budget gets its own tag so notifications do not replace each other', () => {
  assert.notEqual(weekNotification(st(), null, 1).tag, weekNotification(st(), null, 2).tag)
})

test('pace reads over budget when nothing was left to spend, and is skipped when no amount is set', () => {
  assert.equal(paceLine({ kind: 'spend', period: 'monthly', usedPercent: 0, elapsed: 10, overdrawn: true }), 'over budget (month: 10%)')
  assert.equal(weekNotification(st({ budgeted: false }), null, 7).body, 'nothing new')
  assert.equal(weekNotification(st({ budgeted: false, overdrawn: true }), 4000, 7).body, 'spent $40.00 this week')
})

const ea = (bucketId: number, type: 'expense' | 'refund' | 'contribution' | 'withdrawal', amountCents: number, occurredOn = '2026-12-16') => ({ bucketId, type, amountCents, occurredOn })

test('each budget reports its own week', () => {
  const messages = weekMessages([{ ...st(), id: 1 }, { ...st({ name: 'Fun' }), id: 2 }], [], [ea(1, 'expense', 2500)], '2026-12-14', '2026-12-20')
  assert.deepEqual(messages.map(m => [m.title, m.body.split(' · ')[0]]), [['Food', 'spent $25.00 this week'], ['Fun', 'nothing new']])
})

test('other buckets with activity are reported under their own name and kind', () => {
  const others = [{ id: 97, name: 'Quiet', kind: 'spend' }, { id: 98, name: 'Trip', kind: 'savings' }, { id: 99, name: 'Other', kind: 'spend' }]
  const messages = weekMessages([{ ...st(), id: 1 }], others, [ea(98, 'contribution', 50000), ea(99, 'expense', 4000)], '2026-12-14', '2026-12-20')
  assert.deepEqual(messages.map(m => [m.title, m.body.split(' · ')[0]]),
    [['Food', 'nothing new'], ['Trip', 'saved $500.00 this week'], ['Other', 'spent $40.00 this week']])
})

test('a budget overdrawn by earlier months says so even in a quiet week', () => {
  assert.equal(weekNotification(st({ usedPercent: 0, overdrawn: true }), null, 7).body, 'nothing new · over budget (month: 45%)')
})

test('the pace is never a negative percentage', () => {
  assert.equal(paceLine({ kind: 'spend', period: 'monthly', usedPercent: -10, elapsed: 19, overdrawn: false }), '0% used (month: 19%)')
  assert.equal(paceLine({ kind: 'savings', period: 'yearly', usedPercent: -30, elapsed: 19, overdrawn: false }), '0% of target (year: 19%)')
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
