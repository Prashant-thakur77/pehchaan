// Pehchaan service worker: makes the app installable and quick to open. The app shell (HTML, JS, CSS,
// icons, sounds) is cached; anything under /api or /ws always goes to the server (never cached), so
// nothing the person says is ever stored by the browser.
const CACHE = 'pehchaan-shell-v2'
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/fonts/fonts.css', '/sounds/chime.wav', '/sounds/urgent.wav']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/ws')) return
  if (e.request.mode === 'navigate') {
    // pages: the network first (fresh app), the cached shell when offline
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const copy = r.clone()
          caches.open(CACHE).then((c) => c.put('/', copy))
          return r
        })
        .catch(() => caches.match('/')),
    )
    return
  }
  // hashed build files and icons: cache first
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((r) => {
          if (r.ok && (url.pathname.startsWith('/assets/') || /\.(png|svg|wav)$/.test(url.pathname))) {
            const copy = r.clone()
            caches.open(CACHE).then((c) => c.put(e.request, copy))
          }
          return r
        }),
    ),
  )
})
