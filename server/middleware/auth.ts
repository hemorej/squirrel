import { createRateLimiter, needsSession } from '../../shared/utils/authRules'

const allowSignInAttempt = createRateLimiter(20, 60_000)

export default defineEventHandler(async (event) => {
  if (event.path.startsWith('/api/webauthn/')) {
    // X-Real-IP is set by nginx; the app listens on loopback only (HOST in infra/supervisord.conf)
    const ip = getRequestHeader(event, 'x-real-ip') ?? event.node.req.socket.remoteAddress ?? 'unknown'
    if (!allowSignInAttempt(ip)) throw createError({ statusCode: 429, statusMessage: 'Too many attempts. Wait a minute.' })
  }
  if (!needsSession(event.path)) return
  await requireOwner(event)
  // Other subdomains count as "same site" for cookies. Requiring JSON means they cannot post to us without CORS.
  if (event.method === 'POST' && !getRequestHeader(event, 'content-type')?.startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'Send JSON' })
  }
})
