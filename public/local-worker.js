const cacheName =
  'atlas-local-' + new URL(self.location.href).searchParams.get('version')
const apiCache = cacheName + '-workspace'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const response = await fetch('/offline-assets.json', { cache: 'reload' })
      if (!response.ok) throw Error('Manifesto ausente')
      const files = await response.json(),
        cache = await caches.open(cacheName)
      await cache.addAll(files)
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (
          key.startsWith('atlas-local-') &&
          key !== cacheName &&
          key !== apiCache
        )
          await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const { request } = event,
    url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const metadata = url.pathname === '/api/state',
    file = url.pathname.startsWith('/api/files/')
  if (url.pathname.startsWith('/api/') && !metadata && !file) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(metadata || file ? apiCache : cacheName)
      const key = request.mode === 'navigate' ? '/' : request
      try {
        const response = await fetch(request)
        if (metadata && response.ok) {
          const state = await response.clone().json()
          if (state.shared) {
            await caches.delete(apiCache)
            await self.registration.unregister()
          } else await cache.put(key, response.clone())
        } else if (file && response.ok && response.status === 200)
          await cache.put(key, response.clone())
        return response
      } catch (error) {
        const saved = await cache.match(key)
        if (saved) return saved
        throw error
      }
    })(),
  )
})
