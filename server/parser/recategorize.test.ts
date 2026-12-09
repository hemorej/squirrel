import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickAssignments } from './recategorize.ts'

test('keeps only listed subcategories for entries that were sent', () => {
  const sent = [1, 2, 3].map(id => ({ id, merchant: null, note: null, message: null }))
  const picked = pickAssignments(sent, [{ name: 'Parts', description: null }], [
    { id: 1, subcategory: 'Parts' },
    { id: 2, subcategory: 'Made up' },
    { id: 3, subcategory: null },
    { id: 99, subcategory: 'Parts' },
  ])
  assert.deepEqual([...picked], [[1, 'Parts']])
})
