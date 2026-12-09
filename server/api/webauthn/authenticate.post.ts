import { eq } from 'drizzle-orm'
import { useDB } from '../../db'
import { passkeys } from '../../db/schema'

export default defineWebAuthnAuthenticateEventHandler({
  getOptions: () => ({ userVerification: 'required' }),
  storeChallenge: (_event, challenge, attemptId) => storeChallenge(attemptId, challenge),
  getChallenge: (_event, attemptId) => takeChallenge(attemptId),
  async getCredential(event, credentialId) {
    const row = await findPasskey(credentialId)
    if (!row) {
      getLogger('auth').warn('auth.unknown_passkey', { requestId: event.context.requestId })
      throw createError({ statusCode: 401, statusMessage: 'This passkey is not recognised.' })
    }
    return {
      id: row.credentialId,
      publicKey: row.publicKey,
      counter: row.counter,
      backedUp: row.backedUp,
      transports: row.transports as AuthenticatorTransport[] | undefined,
    }
  },
  async onSuccess(event, { credential, authenticationInfo }) {
    if (!authenticationInfo.userVerified) throw createError({ statusCode: 401, statusMessage: 'User verification is required.' })
    await useDB().update(passkeys).set({ counter: authenticationInfo.newCounter })
      .where(eq(passkeys.credentialId, credential.id))
    await replaceUserSession(event, { user: { name: 'owner' }, secure: { credentialId: credential.id } })
    getLogger('auth').info('auth.signed_in', { requestId: event.context.requestId })
  },
})
