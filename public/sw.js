// Shows push alerts and opens the app when one is tapped. No caching, no offline mode.
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { /* show a generic alert */ }
  event.waitUntil(self.registration.showNotification(data.title || 'Squirrel', {
    body: data.body || '',
    icon: '/icon-192.png?v=2',
    tag: data.tag,
    data: { url: data.url || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = open.find(c => new URL(c.url).origin === self.location.origin)
    if (existing) return existing.focus()
    return self.clients.openWindow(event.notification.data?.url || '/')
  })())
})
