/**
 * 基于 Cloudflare Workers Edge Cache (caches.default) 的轻量无状态缓存封装。
 * 无需绑定 KV / D1 / R2，即可在边缘节点复用高频外部接口响应。
 */

const INTERNAL_CACHE_ORIGIN = 'https://edge-cache.itabs.internal'

function getEdgeCache(): Cache | null {
  if (typeof caches === 'undefined' || !caches.default) return null
  return caches.default
}

function buildCacheRequest(key: string): Request {
  return new Request(`${INTERNAL_CACHE_ORIGIN}/${encodeURIComponent(key)}`, {
    method: 'GET',
  })
}

export async function edgeCacheGetJson<T>(key: string): Promise<T | null> {
  const cache = getEdgeCache()
  if (!cache) return null
  try {
    const hit = await cache.match(buildCacheRequest(key))
    if (!hit) return null
    return (await hit.json()) as T
  } catch {
    return null
  }
}

export async function edgeCachePutJson(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  const cache = getEdgeCache()
  if (!cache || ttlSeconds <= 0) return
  try {
    const res = new Response(JSON.stringify(value), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${Math.floor(ttlSeconds)}`,
      },
    })
    await cache.put(buildCacheRequest(key), res)
  } catch {
    // 忽略边缘缓存写入异常（如本地无缓存支持）
  }
}

export async function edgeCacheDelete(key: string): Promise<void> {
  const cache = getEdgeCache()
  if (!cache) return
  try {
    await cache.delete(buildCacheRequest(key))
  } catch {
    // 忽略删除异常
  }
}
