import assert from 'node:assert/strict'
import { test } from 'node:test'
import { savingsState, spendPace, spendState } from './status.ts'

test('spend states', () => {
  assert.equal(spendState(10, 100, 1000).key, 'plenty')
  assert.equal(spendState(50, 500, 1000).key, 'half')
  assert.equal(spendState(85, 850, 1000).key, 'heads-up')
  assert.equal(spendState(100, 1000, 1000).key, 'heads-up')
  assert.equal(spendState(105, 1050, 1000).key, 'overspent')
  assert.equal(spendState(null, 500, 0).key, 'overspent')
  assert.equal(spendState(null, 0, 0).key, 'plenty')
  assert.equal(spendState(null, 0, -5000).key, 'overspent')
})
test('spend pace', () => {
  assert.equal(spendPace(62, 94)?.key, 'under')
  assert.equal(spendPace(70, 50)?.key, 'ahead')
})
test('savings states', () => {
  assert.equal(savingsState(300000, 300000, 50).key, 'reached')
  assert.equal(savingsState(210000, 300000, 94).key, 'behind')
  assert.equal(savingsState(150000, 300000, 50).key, 'on-pace')
})
