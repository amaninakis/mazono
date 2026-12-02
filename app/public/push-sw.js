/*
 * Phone notifications (installation owner, Settings → Security): shows what the server sends
 * and opens Security when tapped. Loaded into the app's service worker (vite.config.ts).
 */

const SECURITY_PAGE = '/settings/security'

globalThis.addEventListener('push', (event) => {
  let message = { title: 'Mazono', body: '' }
  try {
    message = { ...message, ...event.data.json() }
  } catch {
    // An empty or unreadable message still shows, with the app's name.
  }
  event.waitUntil(
    globalThis.registration.showNotification(message.title, {
      body: message.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: SECURITY_PAGE },
    }),
  )
})

globalThis.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? SECURITY_PAGE
  event.waitUntil(
    globalThis.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const client = open.find((each) => 'focus' in each)
      if (client) {
        void client.navigate(url)
        return client.focus()
      }

      return globalThis.clients.openWindow(url)
    }),
  )
})
