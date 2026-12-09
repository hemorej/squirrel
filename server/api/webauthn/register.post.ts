import { z } from 'zod'
import { useDB } from '../../db'
import { enrollmentTokens, passkeys } from '../../db/schema'

const Owner = z.object({ userName: z.literal('owner'), token: z.string().min(20).max(200) })
const invalidToken = () => createError({ statusCode: 401, statusMessage: 'This setup link is invalid or has expired.' })

/** Creates a passkey. Requires a one-time token generated on the server. */
export default defineWebAuthnRegisterEventHandler({
  async validateUser(body, event) {
    const parsed = Owner.safeParse(body)
    if (!parsed.success) throw invalidToken()
    const [row] = await useDB().select().from(enrollmentTokens).where(usableToken(parsed.data.token)).limit(1)
    if (!row) {
      getLogger('auth').warn('auth.enroll_rejected', { requestId: event.context.requestId })
      throw invalidToken()
    }
    // the token must survive validation so onSuccess can consume it
    return { ...body, token: parsed.data.token }
  },
  getOptions: () => ({
    rpName: 'Squirrel',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  }),
  storeChallenge: (_event, challenge, attemptId) => storeChallenge(attemptId, challenge),
  getChallenge: (_event, attemptId) => takeChallenge(attemptId),
  async onSuccess(event, { user, credential, registrationInfo }) {
    if (!registrationInfo.userVerified) throw createError({ statusCode: 401, statusMessage: 'User verification is required.' })

    await useDB().transaction(async (tx) => {
      const used = await tx.update(enrollmentTokens).set({ usedAt: new Date() })
        .where(usableToken(String((user as { token?: unknown }).token))).returning()
      if (!used.length) throw invalidToken()
      await tx.insert(passkeys).values({
        credentialId: credential.id,
        publicKey: credential.publicKey,
        counter: credential.counter,
        backedUp: credential.backedUp,
        transports: credential.transports,
      })
    })
    await replaceUserSession(event, { user: { name: 'owner' }, secure: { credentialId: credential.id } })
    getLogger('auth').info('auth.passkey_created', { requestId: event.context.requestId })
  },
})
