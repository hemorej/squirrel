import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBudgetDollars, parseDollars } from './entryInput.ts'

test('reads dollar amounts exactly', () => {
  assert.deepEqual(['20', '$1,234.5', '0.07', '19.99'].map(parseDollars), [2000, 123450, 7, 1999])
  assert.deepEqual(['', '0', '-5', '1.234', 'ten'].map(parseDollars), [null, null, null, null, null])
})

test('a budget can be set to zero, but a blank field is not zero', () => {
  assert.deepEqual(['0', '$0.00', '3,100'].map(parseBudgetDollars), [0, 0, 310000])
  assert.deepEqual(['', '  ', '$', '.', '-0'].map(parseBudgetDollars), [null, null, null, null, null])
})
