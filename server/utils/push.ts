import { sendNotification } from 'web-push'
import { eq } from 'drizzle-orm'
import { useDB } from '../db'
import { pushSubscriptions } from '../db/schema'

export interface PushMessage { title: string, body: string, tag?: string }

export const pushConfigured = () => {
  const { vapidPublicKey, vapidPrivateKey } = useRuntimeConfig()
  return !!vapidPublicKey && !!vapidPrivateKey
}

/**
 * Sends to every saved device. Returns how many accepted it and how many failed in a way worth retrying;
 * devices the push service says are gone are forgotten and count as neither.
 */
export async function sendPush(message: PushMessage): Promise<{ delivered: number, failed: number }> {
  const { vapidPublicKey, vapidPrivateKey, vapidSubject } = useRuntimeConfig()
  if (!vapidPublicKey || !vapidPrivateKey) return { delivered: 0, failed: 0 }
  const db = useDB()
  const log = getLogger('push')
  const devices = await db.select().from(pushSubscriptions)
  let delivered = 0
  let failed = 0
  await Promise.all(devices.map(async (d) => {
    try {
      await sendNotification(
        { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
        JSON.stringify({ ...message, url: '/' }),
        { vapidDetails: { subject: vapidSubject, publicKey: vapidPublicKey, privateKey: vapidPrivateKey }, TTL: 24 * 60 * 60, urgency: 'normal', timeout: 5_000 },
      )
      delivered++
    }
    catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, d.endpoint))
      else failed++
      log.warn('push.failed', { status: err?.statusCode, reason: String(err?.message ?? err).slice(0, 200) })
    }
  }))
  return { delivered, failed }
}
