import { Hono } from 'hono'
import type { HolidayDayInfo, HolidayFetchStatus, YearHolidaysResponse } from '@shared/schema'
import {
  fetchHolidayCnYear,
  holidayCacheTtlSeconds,
  isHolidaySourceYear,
  parseHolidayYear,
  type HolidayCnFetchResult,
} from '@shared/holidayCn'
import type { AppEnv } from '../types'
import { edgeCacheGetJson, edgeCachePutJson } from '../utils/edgeCache'

/** 边缘缓存条目：把「未发布」与「已发布」一并缓存，避免每次请求都空等上游超时 */
interface HolidayCacheEntry {
  status: Exclude<HolidayFetchStatus, 'error'>
  days: Record<string, HolidayDayInfo>
}

export const calendarRoutes = new Hono<AppEnv>()

calendarRoutes.get('/holidays', async (c) => {
  const now = new Date()
  const year = parseHolidayYear(c.req.query('year'), now.getFullYear())
  const cacheKey = `calendar:holidays:v2:${year}`

  const cached = await edgeCacheGetJson<HolidayCacheEntry>(cacheKey)
  if (cached && (cached.status === 'ok' || cached.status === 'miss')) {
    const body: YearHolidaysResponse = { year, days: cached.days, status: cached.status }
    c.header('Cache-Control', `public, max-age=${holidayCacheTtlSeconds(year, cached.status, now)}`)
    return c.json(body)
  }

  const result: HolidayCnFetchResult = isHolidaySourceYear(year)
    ? await fetchHolidayCnYear(year)
    : { status: 'miss', days: {} }

  const ttl = holidayCacheTtlSeconds(year, result.status, now)
  if (result.status !== 'error' && ttl > 0) {
    // 仅缓存 ok / miss；网络异常不写缓存，让下一次请求立刻重试
    await edgeCachePutJson(cacheKey, { status: result.status, days: result.days }, ttl)
  }

  const body: YearHolidaysResponse = { year, days: result.days, status: result.status }
  if (ttl > 0) {
    c.header('Cache-Control', `public, max-age=${ttl}`)
  } else {
    c.header('Cache-Control', 'no-store')
  }
  return c.json(body)
})
