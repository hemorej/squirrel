/** The public half of the push key; the browser needs it to subscribe. */
export default defineEventHandler(() => {
  const { vapidPublicKey } = useRuntimeConfig()
  if (!vapidPublicKey) throw createError({ statusCode: 503, statusMessage: 'Alerts are not set up on the server yet.' })
  return { key: vapidPublicKey }
})
