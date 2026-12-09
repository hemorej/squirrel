import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatCents } from './money.ts'

test('formats cents as dollars', () => {
  assert.equal(formatCents(123450), '$1,234.50')
  assert.equal(formatCents(-5), '-$0.05')
})
