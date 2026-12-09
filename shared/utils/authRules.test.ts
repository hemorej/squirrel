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

test('rate limiter keeps counting when many keys arrive', () => {
  const allow = createRateLimiter(1, 1000, 2)
  assert.deepEqual([allow('a', 0), allow('b', 0), allow('c', 0), allow('a', 1)], [true, true, false, false])
  // once the window has passed, expired keys make room
  assert.equal(allow('c', 1000), true)
})
