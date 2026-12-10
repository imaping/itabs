import { Hono } from 'hono'
import type { AppEnv } from '../types'
import { edgeCacheGetJson, edgeCachePutJson } from '../utils/edgeCache'

const SUGGEST_CACHE_TTL_SECONDS = 60 * 10 // 10 分钟

async function fetchSuggestions(engine: string, q: string): Promise<string[]> {
  const encoded = encodeURIComponent(q)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)

  try {
    if (engine === 'baidu') {
      const res = await fetch(`https://suggestion.baidu.com/su?wd=${encoded}&action=opensearch`, {
        signal: controller.signal,
      })
      if (!res.ok) return []
      const data = (await res.json()) as [string, string[]]
      return Array.isArray(data[1]) ? data[1].slice(0, 8) : []
    }

    if (engine === 'google') {
      const res = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&q=${encoded}`,
        { signal: controller.signal },
      )
      if (!res.ok) return []
      const data = (await res.json()) as [string, string[]]
      return Array.isArray(data[1]) ? data[1].slice(0, 8) : []
    }

    // 默认使用 Bing OpenSearch 接口
    const res = await fetch(`https://api.bing.com/osjson.aspx?query=${encoded}`, {
      signal: controller.signal,
    })
    if (!res.ok) return []
    const data = (await res.json()) as [string, string[]]
    return Array.isArray(data[1]) ? data[1].slice(0, 8) : []
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

export const searchRoutes = new Hono<AppEnv>()

searchRoutes.get('/suggest', async (c) => {
  const q = c.req.query('q')?.trim()
  const engine = c.req.query('engine') || 'bing'

  if (!q || q.length > 80 || engine === 'none') {
    return c.json({ suggestions: [] })
  }

  const cacheKey = `suggest:${engine}:${q.toLowerCase()}`
  const cached = await edgeCacheGetJson<string[]>(cacheKey)
  if (cached) {
    return c.json({ suggestions: cached })
  }

  const suggestions = await fetchSuggestions(engine, q)
  if (suggestions.length > 0) {
    await edgeCachePutJson(cacheKey, suggestions, SUGGEST_CACHE_TTL_SECONDS)
  }
  return c.json({ suggestions })
})
