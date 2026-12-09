// Applies the same revocation check when the browser asks who is signed in.
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (_session, event) => {
    await requireOwner(event as Parameters<typeof requireOwner>[0])
  })
})
