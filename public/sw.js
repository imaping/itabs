const SHELL_CACHE_NAME = 'mytab-shell-v3'
const ICON_CACHE_NAME = 'mytab-icons-v2'
const MAX_ICON_CACHE_ENTRIES = 300
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE_NAME, ICON_CACHE_NAME])
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !validCaches.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function trimIconCache(cache) {
  const keys = await cache.keys()
  if (keys.length <= MAX_ICON_CACHE_ENTRIES) return
  const excess = keys.length - MAX_ICON_CACHE_ENTRIES
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)))
}

function isCacheableIconRequest(url) {
  if (url.origin !== self.location.origin) return false
  if (url.pathname === '/api/icon') {
    return url.searchParams.get('refresh') !== '1'
  }
  if (url.pathname.startsWith('/api/media/file/icon/')) {
    return true
  }
  return false
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // 静态托管图标（/api/icon 与 R2 icon 文件）：Cache-First，二次打开 0 网络往返瞬出
  if (isCacheableIconRequest(url)) {
    event.respondWith(
      caches.open(ICON_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached

        const response = await fetch(request)
        const contentType = response.headers.get('content-type') || ''
        if (response.ok && contentType.toLowerCase().startsWith('image/')) {
          cache.put(request, response.clone()).then(() => trimIconCache(cache)).catch(() => undefined)
        }
        return response
      }),
    )
    return
  }

  // 其他 API 请求始终走网络，避免缓存过期的认证或同步数据
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return
  }

  // 同源静态壳资源：缓存优先 + 后台更新（Stale-While-Revalidate）
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone())
            }
            return response
          })
          .catch(() => cached)

        return cached || networkPromise
      }),
    )
  }
})
