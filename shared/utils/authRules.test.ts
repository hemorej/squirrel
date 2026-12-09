import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRateLimiter, needsSession } from './authRules.ts'

test('API routes are protected unless listed', () => {
  for (const path of ['/api/entries', '/api', '//api/entries', '/API/entries', '/api/webauthn/other', '/api/webauthn/register/x']) {
    assert.equal(needsSession(path), true, path)
  }
  for (const path of ['/api/webauthn/register', '/api/webauthn/authenticate?x=1', '/api/_auth/session', '/api/health', '/login', '/']) {
    assert.equal(needsSession(path), false, path)
  }
})

test('rate limiter blocks past the limit and resets after the window', () => {
  const allow = createRateLimiter(2, 1000)
  assert.deepEqual([allow('a', 0), allow('a', 1), allow('a', 2), allow('b', 2), allow('a', 1000)], [true, true, false, true, true])
})
