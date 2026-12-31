/** Sends the weekly summary now (one notification per budget), so you can check alerts reach your phone. */
export default defineEventHandler(async () => {
  if (!pushConfigured()) throw createError({ statusCode: 503, statusMessage: 'Alerts are not set up on the server yet.' })
  let delivered = 0
  for (const message of await weeklySummary()) delivered += (await sendPush(message)).delivered
  if (!delivered) throw createError({ statusCode: 409, statusMessage: 'No device accepted it. Enable alerts on your phone first.' })
  return { delivered }
})
