import type { BingWallpaperItem } from '@shared/schema'
import type { WorkerBindings } from '../types'

const BING_KV_KEY = 'bing:wallpapers:v1'
const BING_CACHE_TTL_SECONDS = 60 * 60 * 26 // 26 小时

interface BingApiResponse {
  images?: Array<{
    startdate?: string
    title?: string
    copyright?: string
    urlbase?: string
    url?: string
  }>
}

export async function refreshBingWallpapers(env: WorkerBindings): Promise<BingWallpaperItem[]> {
  const endpoint = 'https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN'
  const res = await fetch(endpoint, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; itabsWallpaperBot/1.0)',
    },
  })

  if (!res.ok) {
    throw new Error(`Bing API responded with ${res.status}`)
  }

  const data = (await res.json()) as BingApiResponse
  const items: BingWallpaperItem[] = (data.images ?? [])
    .filter((img) => Boolean(img.urlbase || img.url))
    .map((img) => {
      const base = img.urlbase ? `https://cn.bing.com${img.urlbase}` : `https://cn.bing.com${img.url}`
      return {
        date: img.startdate || '',
        title: img.title || '必应每日壁纸',
        copyright: img.copyright || '',
        url: img.urlbase ? `${base}_1920x1080.jpg` : base,
        thumbUrl: img.urlbase ? `${base}_640x360.jpg` : base,
      }
    })

  if (items.length > 0) {
    await env.CACHE.put(BING_KV_KEY, JSON.stringify(items), {
      expirationTtl: BING_CACHE_TTL_SECONDS,
    })
  }
  return items
}

export async function getBingWallpapers(env: WorkerBindings): Promise<BingWallpaperItem[]> {
  const cached = await env.CACHE.get<BingWallpaperItem[]>(BING_KV_KEY, 'json')
  if (cached && cached.length > 0) {
    return cached
  }
  try {
    return await refreshBingWallpapers(env)
  } catch {
    return []
  }
}
