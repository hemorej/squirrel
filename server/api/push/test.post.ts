/** Sends the weekly summary now, so you can check alerts reach your phone. */
export default defineEventHandler(async () => {
  if (!pushConfigured()) throw createError({ statusCode: 503, statusMessage: 'Alerts are not set up on the server yet.' })
  const { delivered } = await sendPush(await weeklySummary())
  if (!delivered) throw createError({ statusCode: 409, statusMessage: 'No device accepted it. Enable alerts on your phone first.' })
  return { delivered }
})
