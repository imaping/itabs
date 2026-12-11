import type {
  BingWallpaperItem,
  ItabBackupEnvelope,
  SiteMetaResult,
  WeatherForecastResponse,
  WeatherLocation,
  YearHolidaysResponse,
} from '@shared/schema'
import { isExtensionRuntime } from './extension'
import { extensionApi } from './extensionApi'

export interface WebDavAuthPayload {
  endpoint: string
  username: string
  password: string
  remotePath: string
}

export interface WebDavProxyResponse<T = undefined> {
  ok: boolean
  code?: 'INVALID_CONFIG' | 'AUTH_FAILED' | 'NOT_FOUND' | 'NETWORK_ERROR'
  message?: string
  error?: string
  syncedAt?: number
  etag?: string
  remoteFileExists?: boolean
  data?: T
}

export class ApiError extends Error {
  status: number
  data: Record<string, unknown>

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

/** 带超时保护的 JSON 请求；timeoutMs <= 0 表示不设超时 */
async function requestJson<T>(url: string, init?: RequestInit, timeoutMs = 0): Promise<T> {
  const controller = timeoutMs > 0 ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null

  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      signal: controller?.signal ?? init?.signal ?? null,
      headers: {
        ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) {
      throw new ApiError(
        typeof data.error === 'string' ? data.error : `请求失败 (${res.status})`,
        res.status,
        data,
      )
    }
    return data as T
  } finally {
    if (timer !== null) clearTimeout(timer)
  }
}

/**
 * 纯无状态辅助 API：
 * - Cloudflare Web 模式：走同源 `/api/*` 无状态边缘 Worker 代理；
 * - 浏览器扩展模式：直接调用 extensionApi（依托 MV3 host_permissions 免服务端运行）。
 */
export const api = {
  fetchSiteMeta: (url: string, refresh = false) =>
    isExtensionRuntime()
      ? extensionApi.fetchSiteMeta(url, refresh)
      : requestJson<SiteMetaResult>(
          `/api/meta/fetch?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`,
        ),

  getSearchSuggestions: (engine: string, q: string) =>
    isExtensionRuntime()
      ? extensionApi.getSearchSuggestions(engine, q)
      : requestJson<{ suggestions: string[] }>(
          `/api/search/suggest?engine=${encodeURIComponent(engine)}&q=${encodeURIComponent(q)}`,
        ),

  getBingWallpapers: () =>
    isExtensionRuntime()
      ? extensionApi.getBingWallpapers()
      : requestJson<{ items: BingWallpaperItem[] }>('/api/wallpaper/bing'),

  getWeather: (params?: {
    lat?: number
    lon?: number
    name?: string
    admin1?: string
    country?: string
    refresh?: boolean
  }) => {
    if (isExtensionRuntime()) {
      return extensionApi.getWeather(params)
    }
    const qs = new URLSearchParams()
    if (params?.lat !== undefined && params?.lon !== undefined) {
      qs.set('lat', String(params.lat))
      qs.set('lon', String(params.lon))
    }
    if (params?.name) qs.set('name', params.name)
    if (params?.admin1) qs.set('admin1', params.admin1)
    if (params?.country) qs.set('country', params.country)
    if (params?.refresh) qs.set('refresh', '1')
    const query = qs.toString()
    return requestJson<WeatherForecastResponse>(`/api/weather/current${query ? `?${query}` : ''}`)
  },

  searchWeatherCity: (q: string) =>
    isExtensionRuntime()
      ? extensionApi.searchWeatherCity(q)
      : requestJson<{ items: WeatherLocation[] }>(`/api/weather/search?q=${encodeURIComponent(q)}`),

  getYearHolidays: (year: number) =>
    isExtensionRuntime()
      ? extensionApi.getYearHolidays(year)
      : requestJson<YearHolidaysResponse>(`/api/calendar/holidays?year=${year}`, undefined, 9000),

  // 无状态 WebDAV 转发（不存储用户凭据与备份文件）
  webdavTest: (payload: WebDavAuthPayload) =>
    requestJson<WebDavProxyResponse>('/api/webdav/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  webdavPush: (payload: WebDavAuthPayload & { envelope: ItabBackupEnvelope }) =>
    requestJson<WebDavProxyResponse>('/api/webdav/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  webdavPull: (payload: WebDavAuthPayload) =>
    requestJson<WebDavProxyResponse<ItabBackupEnvelope>>('/api/webdav/pull', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
