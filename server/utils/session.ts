import type { H3Event } from 'h3'

/** A session counts only while the passkey that created it still exists. */
export async function requireOwner(event: H3Event) {
  const { secure } = await requireUserSession(event)
  if (!secure?.credentialId || !await findPasskey(secure.credentialId)) {
    await clearUserSession(event)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
}
