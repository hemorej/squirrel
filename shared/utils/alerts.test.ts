import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clockIn, dueAlerts, elapsedPercent, type AlertRule } from './alerts.ts'

const rules: AlertRule[] = [
  { id: 1, kind: 'threshold', percent: 50 }, { id: 2, kind: 'threshold', percent: 80 },
  { id: 3, kind: 'threshold', percent: 100 }, { id: 4, kind: 'pace', percent: 15 },
]
const ids = (r: AlertRule[]) => r.map(x => x.id)

test('nothing fires below the first threshold', () => {
  assert.deepEqual(dueAlerts(rules, new Set(), 49, 50), { fire: [], mark: [] })
})

test('crossing several thresholds at once sends only the highest and records the rest', () => {
  const d = dueAlerts(rules, new Set(), 85, 90)
  assert.deepEqual(ids(d.fire), [2])
  assert.deepEqual(d.mark.sort(), [1, 2])
})

test('a threshold fires once, and a later one still fires', () => {
  assert.deepEqual(dueAlerts(rules, new Set([1, 2]), 85, 90).fire, [])
  assert.deepEqual(ids(dueAlerts(rules, new Set([1, 2]), 101, 90).fire), [3])
})

test('pace fires when spending runs 15 points ahead of the calendar', () => {
  assert.deepEqual(ids(dueAlerts(rules, new Set(), 30, 14).fire), [4])
  assert.deepEqual(dueAlerts(rules, new Set(), 30, 16).fire, [])
  assert.deepEqual(dueAlerts(rules, new Set([4]), 40, 14).fire, [])
})

test('savings milestones and behind-pace', () => {
  const savings: AlertRule[] = [{ id: 5, kind: 'milestone', percent: 50 }, { id: 6, kind: 'milestone', percent: 100 }, { id: 7, kind: 'behind', percent: 10 }]
  assert.deepEqual(ids(dueAlerts(savings, new Set(), 55, 50).fire), [5])
  assert.deepEqual(ids(dueAlerts(savings, new Set(), 20, 50).fire), [7])
  assert.deepEqual(dueAlerts(savings, new Set(), 45, 50).fire, [])
})

test('elapsed share of the month and year', () => {
  assert.equal(Math.round(elapsedPercent('monthly', '2026-12-15') * 10) / 10, 48.4)
  assert.equal(elapsedPercent('yearly', '2026-12-31'), 100)
  assert.equal(Math.round(elapsedPercent('yearly', '2026-07-02')), 50)
})

test('Toronto clock reads Sunday 18:00 from UTC', () => {
  assert.deepEqual(clockIn('America/Toronto', new Date('2026-12-13T23:00:00Z')), { date: '2026-12-13', sunday: true, hour: 18, minute: 0 })
  assert.equal(clockIn('America/Toronto', new Date('2026-12-14T03:00:00Z')).date, '2026-12-13')
})
