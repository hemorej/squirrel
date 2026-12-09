import { z } from 'zod'
import { useDB } from '../../db'
import { pushSubscriptions } from '../../db/schema'

const Body = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})

export default defineEventHandler(async (event) => {
  const body = Body.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'That device could not be saved.' })
  const { endpoint, keys } = body.data
  await useDB().insert(pushSubscriptions).values({ endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: keys.p256dh, auth: keys.auth } })
  getLogger('push').info('push.subscribed', { requestId: event.context.requestId })
  return { ok: true }
})
