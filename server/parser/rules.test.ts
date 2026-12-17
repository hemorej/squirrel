import { test } from 'node:test'
import assert from 'node:assert/strict'
import { InvalidParse, merchantKey, resolve, type ParserContext, type ParserOutput } from './rules.ts'

const bucket = (name: string, kind: 'spend' | 'savings' = 'spend', subs: string[] = []) =>
  ({ name, kind, description: null, isFallback: name === 'Other', subcategories: subs.map(s => ({ name: s, description: null })) })
const ctx: ParserContext = {
  today: '2026-12-08',
  timeZone: 'America/Toronto',
  buckets: [bucket('Photography', 'spend', ['Lab']), bucket('Cycling', 'spend', ['Kit']), bucket('Savings', 'savings'), bucket('Other')],
  merchantRules: [{ merchantKey: 'cafe abc', bucket: 'Other', subcategory: null }],
}
const out = (over: Partial<ParserOutput> = {}): ParserOutput => ({
  action: 'entry', type: 'expense', amount_cents: 2000, bucket: 'Photography', subcategory: 'Lab', occurred_on: '2026-12-05',
  merchant: 'Café ABC', note: null, explicit_bucket: false, suggested_category: null, question: null, ...over,
})

test('merchant names ignore case, accents and punctuation', () => {
  assert.equal(merchantKey('  Café-ABC. '), 'cafe abc')
})

test('a remembered merchant overrides the model', () => {
  const r = resolve(ctx, out())
  assert.equal(r.action === 'entry' && r.bucket, 'Other')
  assert.equal(r.action === 'entry' && r.subcategory, null)
})

test('naming a bucket in the message beats the rule', () => {
  const r = resolve(ctx, out({ explicit_bucket: true }))
  assert.equal(r.action === 'entry' && r.bucket, 'Photography')
})

test('a subcategory from another bucket is dropped', () => {
  const r = resolve(ctx, out({ merchant: null, subcategory: 'Kit' }))
  assert.equal(r.action === 'entry' && r.subcategory, null)
})

test('rejects bad amounts, dates and type/bucket mismatches', () => {
  for (const bad of [{ amount_cents: 0 }, { amount_cents: 1.5 }, { occurred_on: '2026-12-09' }, { occurred_on: '2026-02-30' },
    { type: 'contribution' as const, merchant: null }, { bucket: 'Savings', merchant: null }]) {
    assert.throws(() => resolve(ctx, out(bad)), InvalidParse, JSON.stringify(bad))
  }
})

test('a suggested category is kept only when the entry fell to Other with nothing to explain it', () => {
  const fell = { merchant: 'Cinéma Beaubien', bucket: 'Other', subcategory: null, suggested_category: ' Cinema ' }
  const kept = resolve(ctx, out(fell))
  assert.equal(kept.action === 'entry' && kept.suggestedCategory, 'Cinema')
  const none = (over: Partial<ParserOutput>) => {
    const r = resolve(ctx, out({ ...fell, ...over }))
    return r.action === 'entry' && r.suggestedCategory
  }
  assert.equal(none({ bucket: 'Photography' }), null)
  assert.equal(none({ explicit_bucket: true }), null)
  assert.equal(none({ suggested_category: 'cycling' }), null)
  assert.equal(none({ suggested_category: '  ' }), null)
  // a remembered merchant already chose Other for this one
  assert.equal(none({ merchant: 'Café ABC' }), null)
})
