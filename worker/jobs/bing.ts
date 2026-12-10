import type { BingWallpaperItem } from '@shared/schema'
import { edgeCacheGetJson, edgeCachePutJson } from '../utils/edgeCache'

const BING_CACHE_KEY = 'bing:wallpapers:v2'
const BING_CACHE_TTL_SECONDS = 60 * 60 * 6 // 6 小时边缘缓存，零 KV/Cron 依赖

interface BingApiResponse {
  images?: Array<{
    startdate?: string
    title?: string
    copyright?: string
    urlbase?: string
    url?: string
  }>
}

export async function refreshBingWallpapers(): Promise<BingWallpaperItem[]> {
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
    await edgeCachePutJson(BING_CACHE_KEY, items, BING_CACHE_TTL_SECONDS)
  }
  return items
}

export async function getBingWallpapers(): Promise<BingWallpaperItem[]> {
  const cached = await edgeCacheGetJson<BingWallpaperItem[]>(BING_CACHE_KEY)
  if (cached && cached.length > 0) {
    return cached
  }
  try {
    return await refreshBingWallpapers()
  } catch {
    return []
  }
}
