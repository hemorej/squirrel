import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDollars } from './entryInput.ts'

test('reads dollar amounts exactly', () => {
  assert.deepEqual(['20', '$1,234.5', '0.07', '19.99'].map(parseDollars), [2000, 123450, 7, 1999])
  assert.deepEqual(['', '0', '-5', '1.234', 'ten'].map(parseDollars), [null, null, null, null, null])
})
