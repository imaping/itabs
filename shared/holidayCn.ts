import type { HolidayDayInfo, HolidayFetchStatus } from './schema'

/**
 * holiday-cn 官方调休年表的共享抓取实现（Cloudflare Worker 与浏览器扩展通用）
 *
 * - 多源兜底：jsDelivr（cdn / gcore / fastly）+ GitHub raw，避免单一 CDN 故障时整体不可用；
 * - 区分「上游未发布（404）」与「网络异常」，让调用方使用不同的负缓存与重试策略；
 * - 仅依赖 fetch / AbortController / setTimeout，可在 Worker 与 MV3 扩展环境直接运行。
 */

/** holiday-cn 最早收录年份 */
export const HOLIDAY_SOURCE_MIN_YEAR = 2007
/** 远未来年份无需请求 */
export const HOLIDAY_SOURCE_MAX_YEAR = 2099

/** 已定型的年份（早于当前年）缓存 7 天 */
export const HOLIDAY_TTL_SETTLED_SECONDS = 60 * 60 * 24 * 7
/** 当前年 / 次年：上游可能随时发布或修订，缓存 1 小时 */
export const HOLIDAY_TTL_ACTIVE_SECONDS = 60 * 60
/** 上游尚未发布该年份时的负缓存 1 小时 */
export const HOLIDAY_MISS_TTL_SECONDS = 60 * 60
/** 网络异常后的退避重试间隔（客户端内存级） */
export const HOLIDAY_ERROR_BACKOFF_MS = 10 * 60_000

export interface HolidayCnFetchResult {
  status: HolidayFetchStatus
  days: Record<string, HolidayDayInfo>
}

export interface HolidayCnFetchOptions {
  /** 单个源的超时（毫秒），默认 3500 */
  timeoutMs?: number
  /** 自定义源列表（代理或调试场景） */
  urls?: string[]
}

/** holiday-cn 逐年 JSON 的候选镜像（按优先级从快到慢） */
export function buildHolidayCnUrls(year: number): string[] {
  const repo = `NateScarlet/holiday-cn@master/${year}.json`
  return [
    `https://cdn.jsdelivr.net/gh/${repo}`,
    `https://gcore.jsdelivr.net/gh/${repo}`,
    `https://fastly.jsdelivr.net/gh/${repo}`,
    `https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`,
  ]
}

/** 该年份是否在 holiday-cn 的收录范围内 */
export function isHolidaySourceYear(year: number): boolean {
  return Number.isFinite(year) && year >= HOLIDAY_SOURCE_MIN_YEAR && year <= HOLIDAY_SOURCE_MAX_YEAR
}

/** 严格解析年份参数：仅接受 4 位数字，越界或非法时回落到 fallback */
export function parseHolidayYear(raw: unknown, fallback: number): number {
  const text = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : ''
  if (!/^\d{4}$/.test(text)) return fallback
  const year = Number.parseInt(text, 10)
  return year >= 1900 && year <= 2100 ? year : fallback
}

/** 当前年 / 次年属于「可能变化」的年份，需要更短的缓存 */
export function isActiveHolidayYear(year: number, now = new Date()): boolean {
  return year >= now.getFullYear()
}

/** 按年份与抓取结果给出缓存秒数，0 表示不缓存（交给调用方立即重试） */
export function holidayCacheTtlSeconds(
  year: number,
  status: HolidayFetchStatus,
  now = new Date(),
): number {
  if (status === 'error') return 0
  if (status === 'miss') return HOLIDAY_MISS_TTL_SECONDS
  return isActiveHolidayYear(year, now) ? HOLIDAY_TTL_ACTIVE_SECONDS : HOLIDAY_TTL_SETTLED_SECONDS
}

interface HolidayCnJson {
  year?: number
  days?: Array<{
    name?: string
    date?: string
    isOffDay?: boolean
  }>
}

/** 把 holiday-cn 的 days 数组解析为「日期 → 休 / 班」映射；结构非法或年份不符时返回 null */
export function parseHolidayCnDays(
  json: unknown,
  expectedYear?: number,
): Record<string, HolidayDayInfo> | null {
  if (!json || typeof json !== 'object') return null
  const payload = json as HolidayCnJson
  // 上游文件自带 year 字段，不一致时视为脏数据（镜像误配 / 缓存串味）
  if (expectedYear !== undefined && payload.year !== undefined && payload.year !== expectedYear) {
    return null
  }
  const days = payload.days
  if (!Array.isArray(days)) return null

  const map: Record<string, HolidayDayInfo> = {}
  for (const item of days) {
    if (!item || typeof item.date !== 'string' || typeof item.isOffDay !== 'boolean') continue
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue
    map[item.date] = {
      name: item.name || '',
      isRest: item.isOffDay,
      isWork: !item.isOffDay,
    }
  }
  return map
}

/**
 * 抓取某年的官方调休年表。
 * 返回 `miss` 表示所有源都明确 404（上游未发布），`error` 表示存在网络异常且没有源成功。
 */
export async function fetchHolidayCnYear(
  year: number,
  options?: HolidayCnFetchOptions,
): Promise<HolidayCnFetchResult> {
  const timeoutMs = options?.timeoutMs ?? 3500
  const urls = options?.urls ?? buildHolidayCnUrls(year)
  let sawMiss = false
  let sawError = false

  for (const url of urls) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
      if (res.status === 404) {
        // 该源明确没有这个年份，继续尝试其它源（可能是镜像同步延迟）
        sawMiss = true
        continue
      }
      if (!res.ok) {
        sawError = true
        continue
      }
      const days = parseHolidayCnDays(await res.json().catch(() => null), year)
      if (days === null) {
        sawError = true
        continue
      }
      return { status: 'ok', days }
    } catch {
      // 超时 / 网络异常，换下一个源
      sawError = true
    } finally {
      clearTimeout(timer)
    }
  }

  // 只要有源出现过异常，就不能断言「上游未发布」，按可快速重试的 error 处理
  if (sawMiss && !sawError) return { status: 'miss', days: {} }
  return { status: 'error', days: {} }
}
