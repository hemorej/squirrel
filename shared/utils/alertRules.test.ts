import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alertKindsFor, alertRuleProblem } from './alertRules.ts'

test('spend buckets take threshold and pace, savings buckets milestone and behind', () => {
  assert.deepEqual(alertKindsFor('spend'), ['threshold', 'pace'])
  assert.deepEqual(alertKindsFor('savings'), ['milestone', 'behind'])
})

test('a kind that does not fit the bucket is refused', () => {
  assert.match(alertRuleProblem('spend', 'milestone', 50)!, /do not apply/)
  assert.match(alertRuleProblem('savings', 'threshold', 50)!, /do not apply/)
})

test('percentages must be whole numbers within range', () => {
  assert.equal(alertRuleProblem('spend', 'threshold', 80), null)
  assert.equal(alertRuleProblem('spend', 'threshold', 150), null)
  assert.notEqual(alertRuleProblem('spend', 'threshold', 201), null)
  assert.notEqual(alertRuleProblem('spend', 'pace', 0), null)
  assert.notEqual(alertRuleProblem('savings', 'milestone', 101), null)
  assert.notEqual(alertRuleProblem('savings', 'behind', 12.5), null)
})
