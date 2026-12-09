import { createHash } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { useDB } from '../db'
import { enrollmentTokens, passkeys } from '../db/schema'

// Challenges are single-use and short-lived. One server process, so memory is enough.
const challenges = new Map<string, { challenge: string, expiresAt: number }>()

export function storeChallenge(attemptId: string, challenge: string) {
  const now = Date.now()
  for (const [id, c] of challenges) if (c.expiresAt <= now) challenges.delete(id)
  challenges.set(attemptId, { challenge, expiresAt: now + 5 * 60_000 })
}

export function takeChallenge(attemptId: string): string {
  const found = challenges.get(attemptId)
  challenges.delete(attemptId)
  if (!found || found.expiresAt <= Date.now()) {
    throw createError({ statusCode: 400, statusMessage: 'This attempt expired. Try again.' })
  }
  return found.challenge
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Condition matching an unused, unexpired enrollment token. */
export const usableToken = (token: string) => and(
  eq(enrollmentTokens.tokenHash, hashToken(token)),
  isNull(enrollmentTokens.usedAt),
  gt(enrollmentTokens.expiresAt, new Date()),
)

export async function findPasskey(credentialId: string) {
  const [row] = await useDB().select().from(passkeys).where(eq(passkeys.credentialId, credentialId)).limit(1)
  return row
}
