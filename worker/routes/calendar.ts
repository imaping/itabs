import { Hono } from 'hono'
import type { HolidayDayInfo, YearHolidaysResponse } from '@shared/schema'
import type { AppEnv } from '../types'
import { edgeCacheGetJson, edgeCachePutJson } from '../utils/edgeCache'

const HOLIDAY_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 天
// 上游尚未发布该年份时的负缓存，避免每次请求都空等镜像超时
const HOLIDAY_MISS_TTL_SECONDS = 60 * 60 * 6 // 6 小时

interface HolidayCnJson {
  year?: number
  days?: Array<{
    name?: string
    date?: string
    isOffDay?: boolean
  }>
}

async function fetchHolidayCn(year: number): Promise<Record<string, HolidayDayInfo> | null> {
  const urls = [
    `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`,
    `https://fastly.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`,
  ]

  for (const url of urls) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) continue
      const json = (await res.json()) as HolidayCnJson
      if (!Array.isArray(json.days)) continue

      const map: Record<string, HolidayDayInfo> = {}
      for (const item of json.days) {
        if (!item.date || typeof item.isOffDay !== 'boolean') continue
        map[item.date] = {
          name: item.name || '',
          isRest: item.isOffDay,
          isWork: !item.isOffDay,
        }
      }
      return map
    } catch {
      // 尝试下一个镜像源
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

export const calendarRoutes = new Hono<AppEnv>()

calendarRoutes.get('/holidays', async (c) => {
  const rawYear = Number.parseInt(c.req.query('year') || '', 10)
  const year = Number.isFinite(rawYear) && rawYear >= 2001 && rawYear <= 2099 ? rawYear : new Date().getFullYear()

  const cacheKey = `calendar:holidays:v1:${year}`
  const cached = await edgeCacheGetJson<Record<string, HolidayDayInfo>>(cacheKey)
  if (cached) {
    const body: YearHolidaysResponse = { year, days: cached }
    return c.json(body)
  }

  const days = (await fetchHolidayCn(year)) ?? {}
  if (Object.keys(days).length > 0) {
    await edgeCachePutJson(cacheKey, days, HOLIDAY_CACHE_TTL_SECONDS)
  } else {
    await edgeCachePutJson(cacheKey, {}, HOLIDAY_MISS_TTL_SECONDS)
  }

  const body: YearHolidaysResponse = { year, days }
  return c.json(body)
})
