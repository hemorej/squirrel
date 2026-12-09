// The only API routes reachable without signing in. Everything else under /api is denied.
const PUBLIC_API = new Set([
  '/api/webauthn/register',
  '/api/webauthn/authenticate',
  '/api/health', // for the deploy's health check; says only ok or not
  '/api/_auth/session', // reading or clearing your own cookie
])

export function needsSession(requestPath: string): boolean {
  const path = requestPath.split('?')[0]!
  // match loosely when deciding what is protected, exactly when deciding what is public
  const loose = path.replace(/\/{2,}/g, '/').toLowerCase()
  const isApi = loose === '/api' || loose.startsWith('/api/')
  return isApi && !PUBLIC_API.has(path)
}

/**
 * Fixed-window counter: true while `key` has made at most `limit` calls in the window.
 * Past `maxKeys` keys, expired ones are dropped; if that is not enough, new keys are refused until
 * some expire. Counts are never reset early, so many addresses cannot wipe each other's limits.
 */
export function createRateLimiter(limit: number, windowMs: number, maxKeys = 10_000) {
  const hits = new Map<string, { count: number, resetAt: number }>()
  return (key: string, now = Date.now()): boolean => {
    const hit = hits.get(key)
    if (hit && now < hit.resetAt) return ++hit.count <= limit
    if (!hit && hits.size >= maxKeys) {
      for (const [k, h] of hits) if (now >= h.resetAt) hits.delete(k)
      if (hits.size >= maxKeys) return false
    }
    hits.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
}
