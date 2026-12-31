/* Aplikasi ML Plus — Service Worker ringan (produksi saja)
 * Strategi:
 * - App shell & aset statis same-origin (html/js/css/ikon): stale-while-revalidate.
 * - Request Supabase (*.supabase.co), gambar proxy (wsrv.nl), dan origin eksternal:
 *   PASS-THROUGH / network-only (caching data Supabase ditangani oleh src/lib/dataCache.js).
 */

const CACHE_NAME = 'mlplus-shell-v2'
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

function isBypassedRequest(url) {
  // Jangan pernah cache Supabase API maupun proxy ikon eksternal
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in')) return true
  if (url.hostname === 'wsrv.nl') return true
  if (url.origin !== self.location.origin) return true
  return false
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (isBypassedRequest(url)) {
    return
  }

  // Navigasi halaman (SPA): network-first agar versi baru cepat didapat, fallback cache offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy))
          }
          return response
        })
        .catch(() => caches.match('/index.html'))
    )
    return
  }

  // Aset statis same-origin: stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)

      return cached || fetchPromise
    })
  )
})
