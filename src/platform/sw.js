// version and files are injected at build time. Only exact static URLs are eligible.
const scope = self.registration.scope
const prefix = 'blackbox:' + encodeURIComponent(scope) + ':'
const name = prefix + version
const urls = files.map((f) => new URL(f, scope).href)
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const store = await caches.open(name)
      await store.addAll(urls.map((url) => new Request(url, { cache: 'reload' })))
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      await clients.claim()
    })(),
  ),
)
self.addEventListener('message', (event) => {
  if (event.data === 'APPLY') event.waitUntil(self.skipWaiting())
  if (event.data === 'READY')
    event.waitUntil(
      (async () => {
        const keys = (await (await caches.open(name)).keys()).map((r) => r.url)
        event.ports[0]?.postMessage(urls.every((url) => keys.includes(url)))
      })(),
    )
})
self.addEventListener('fetch', (event) => {
  const r = event.request
  if (r.method !== 'GET') return
  const url = r.url === scope ? scope + 'index.html' : r.url
  if (!urls.includes(url)) return
  event.respondWith(
    caches
      .open(name)
      .then((store) => store.match(url))
      .then((response) => response || fetch(r)),
  )
})
