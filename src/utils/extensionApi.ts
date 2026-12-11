import { findBrandByHostname } from '@shared/brands'
import { buildIconProxyUrl } from '@shared/icon'
import { fetchQWeatherCityLookup, fetchQWeatherForecast } from '@shared/qweather'
import { extractDescription, extractFaviconCandidates, extractTitle } from '@shared/siteMeta'
import type {
  BingWallpaperItem,
  HolidayDayInfo,
  SiteMetaResult,
  WeatherDailyItem,
  WeatherForecastResponse,
  WeatherHourlyItem,
  WeatherLocation,
  YearHolidaysResponse,
} from '@shared/schema'
import { invalidateExtensionIconCache, resolveExtensionIconSrc } from './extensionIcon'
import { getActiveQWeatherConfig } from './qweatherSettings'

const BING_STORAGE_KEY = 'itabs_ext_bing_wallpapers_v1'
const BING_TTL_MS = 1000 * 60 * 60 * 6 // 6 小时
const HOLIDAY_STORAGE_PREFIX = 'itabs_ext_holidays_v1:'
const HOLIDAY_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 天
// 上游尚未发布该年份时的负缓存
const HOLIDAY_MISS_TTL_MS = 1000 * 60 * 60 * 6 // 6 小时
const SUGGEST_TTL_MS = 1000 * 60 * 10 // 10 分钟
const WEATHER_TTL_MS = 1000 * 60 * 20 // 20 分钟
const QWEATHER_FAIL_COOLDOWN_MS = 1000 * 60 * 5 // 和风失败后 5 分钟内直接用 Open-Meteo，避免反复等待
const MAX_HTML_BYTES = 64 * 1024

const FALLBACK_LOCATION: WeatherLocation = {
  name: '北京',
  admin1: '北京市',
  country: '中国',
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: 'Asia/Shanghai',
}

interface TtlCacheEntry<T> {
  value: T
  expiresAt: number
}

const suggestCache = new Map<string, TtlCacheEntry<string[]>>()
const weatherCache = new Map<string, TtlCacheEntry<WeatherForecastResponse>>()
let qweatherCooldownUntil = 0

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500,
  headers?: Record<string, string>,
): Promise<Response | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers,
    })
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

async function fetchJson<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const res = await fetchWithTimeout(url, timeoutMs, { Accept: 'application/json' })
  if (!res || !res.ok) return null
  return (await res.json().catch(() => null)) as T | null
}

async function readLimitedText(response: Response, maxBytes = MAX_HTML_BYTES): Promise<string> {
  if (!response.body) {
    const text = await response.text().catch(() => '')
    return text.slice(0, maxBytes)
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done || !value) break
      if (total + value.byteLength > maxBytes) {
        const remain = maxBytes - total
        if (remain > 0) {
          chunks.push(value.slice(0, remain))
          total += remain
        }
        await reader.cancel().catch(() => undefined)
        break
      }
      chunks.push(value)
      total += value.byteLength
    }
  } catch {
    return ''
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged)
}

function readLocalTtl<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<TtlCacheEntry<T>>
    if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now() && parsed.value !== undefined) {
      return parsed.value
    }
  } catch {
    // 忽略本地缓存读取异常
  }
  return null
}

function writeLocalTtl<T>(key: string, value: T, ttlMs: number): void {
  try {
    localStorage.setItem(key, JSON.stringify({ value, expiresAt: Date.now() + ttlMs }))
  } catch {
    // 忽略配额异常
  }
}

function parseHttpUrl(rawUrl: string): URL | null {
  const clean = rawUrl.trim()
  if (!clean) return null
  const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
  try {
    const u = new URL(normalized)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u
  } catch {
    return null
  }
}

interface BingApiResponse {
  images?: Array<{
    startdate?: string
    title?: string
    copyright?: string
    urlbase?: string
    url?: string
  }>
}

interface OpenMeteoGeoResult {
  results?: Array<{
    name: string
    admin1?: string
    country?: string
    latitude: number
    longitude: number
    timezone?: string
  }>
}

interface OpenMeteoForecastResult {
  timezone?: string
  current?: {
    time?: string
    temperature_2m?: number
    relative_humidity_2m?: number
    apparent_temperature?: number
    is_day?: number
    precipitation?: number
    weather_code?: number
    surface_pressure?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
  }
  hourly?: {
    time?: string[]
    temperature_2m?: number[]
    precipitation_probability?: number[]
    weather_code?: number[]
  }
  daily?: {
    time?: string[]
    weather_code?: number[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
    sunrise?: string[]
    sunset?: string[]
    precipitation_probability_max?: number[]
  }
}

interface OpenMeteoAqiResult {
  current?: {
    us_aqi?: number
    pm2_5?: number
  }
}

interface HolidayCnJson {
  days?: Array<{
    name?: string
    date?: string
    isOffDay?: boolean
  }>
}

function extractUpcoming24Hours(
  hourly: OpenMeteoForecastResult['hourly'],
  currentTime?: string,
): WeatherHourlyItem[] {
  const times = hourly?.time ?? []
  const temps = hourly?.temperature_2m ?? []
  const codes = hourly?.weather_code ?? []
  const pops = hourly?.precipitation_probability ?? []
  if (times.length === 0) return []

  let startIdx = 0
  if (currentTime) {
    const hourPrefix = currentTime.slice(0, 13)
    const idx = times.findIndex((t) => t.slice(0, 13) >= hourPrefix)
    if (idx !== -1) startIdx = idx
  }

  const items: WeatherHourlyItem[] = []
  for (let i = startIdx; i < Math.min(times.length, startIdx + 24); i++) {
    items.push({
      time: times[i],
      temperature: Math.round(temps[i] ?? 0),
      weatherCode: codes[i] ?? 0,
      precipitationProbability: Math.round(pops[i] ?? 0),
    })
  }
  return items
}

function extractDaily(daily: OpenMeteoForecastResult['daily']): WeatherDailyItem[] {
  const dates = daily?.time ?? []
  const codes = daily?.weather_code ?? []
  const maxs = daily?.temperature_2m_max ?? []
  const mins = daily?.temperature_2m_min ?? []
  const pops = daily?.precipitation_probability_max ?? []
  const sunrises = daily?.sunrise ?? []
  const sunsets = daily?.sunset ?? []

  return dates.slice(0, 7).map((date, idx) => ({
    date,
    weatherCode: codes[idx] ?? 0,
    tempMax: Math.round(maxs[idx] ?? 0),
    tempMin: Math.round(mins[idx] ?? 0),
    precipitationProbabilityMax: Math.round(pops[idx] ?? 0),
    sunrise: sunrises[idx],
    sunset: sunsets[idx],
  }))
}

/**
 * 浏览器扩展原生直连 API（依托 MV3 host_permissions，无需任何 Cloudflare Worker 后端即可全功能运行）
 */
export const extensionApi = {
  async fetchSiteMeta(url: string, refresh = false): Promise<SiteMetaResult> {
    const targetUrl = parseHttpUrl(url)
    if (!targetUrl) {
      throw new Error('网址格式不正确，请输入 http:// 或 https:// 网址')
    }

    const brand = findBrandByHostname(targetUrl.hostname)
    const isRootPath = targetUrl.pathname === '/' || targetUrl.pathname === ''
    const fallbackTitle = brand?.name || targetUrl.hostname.replace(/^www\./, '')

    let title = fallbackTitle
    let description: string | undefined = brand?.description
    let htmlCandidates: string[] = []
    let resolvedUrl = targetUrl.toString()

    if (!brand || !isRootPath) {
      const res = await fetchWithTimeout(targetUrl.toString(), 4000, {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      })
      if (res && res.ok) {
        const contentType = res.headers.get('content-type') || ''
        if (contentType.includes('text/html')) {
          resolvedUrl = res.url || targetUrl.toString()
          const html = await readLimitedText(res, MAX_HTML_BYTES)
          title = extractTitle(html) || fallbackTitle
          description = extractDescription(html) || description
          try {
            htmlCandidates = extractFaviconCandidates(html, new URL(resolvedUrl))
          } catch {
            htmlCandidates = []
          }
        }
      }
    }

    const baseProxyUrl = buildIconProxyUrl(targetUrl.origin)
    if (refresh && baseProxyUrl) {
      await invalidateExtensionIconCache(baseProxyUrl)
    }

    const iconResult = baseProxyUrl
      ? await resolveExtensionIconSrc(baseProxyUrl, {
          fallbackSiteUrl: targetUrl.origin,
          htmlCandidates: htmlCandidates.length > 0 ? htmlCandidates : undefined,
          forceRefresh: refresh,
        })
      : { url: undefined, fromBrand: false }

    const proxyFavicon = iconResult.url
      ? buildIconProxyUrl(targetUrl.origin, refresh ? { version: Date.now() } : undefined)
      : undefined

    const recommendedBgColor =
      iconResult.url && brand && iconResult.fromBrand
        ? brand.bgColor
        : iconResult.url
          ? '#ffffff'
          : undefined

    return {
      url: resolvedUrl,
      title,
      description,
      favicon: proxyFavicon,
      bgColor: recommendedBgColor,
    }
  },

  async getSearchSuggestions(engine: string, q: string): Promise<{ suggestions: string[] }> {
    const clean = q.trim()
    if (!clean || clean.length > 80 || engine === 'none') {
      return { suggestions: [] }
    }

    const cacheKey = `${engine}:${clean.toLowerCase()}`
    const cached = suggestCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return { suggestions: cached.value }
    }

    const encoded = encodeURIComponent(clean)
    let endpoint = `https://api.bing.com/osjson.aspx?query=${encoded}`
    if (engine === 'baidu') {
      endpoint = `https://suggestion.baidu.com/su?wd=${encoded}&action=opensearch`
    } else if (engine === 'google') {
      endpoint = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encoded}`
    }

    const data = await fetchJson<[string, string[]]>(endpoint, 2500)
    const suggestions = Array.isArray(data?.[1]) ? data[1].slice(0, 8) : []
    if (suggestions.length > 0) {
      suggestCache.set(cacheKey, { value: suggestions, expiresAt: Date.now() + SUGGEST_TTL_MS })
    }
    return { suggestions }
  },

  async getBingWallpapers(): Promise<{ items: BingWallpaperItem[] }> {
    const cached = readLocalTtl<BingWallpaperItem[]>(BING_STORAGE_KEY)
    if (cached && cached.length > 0) {
      return { items: cached }
    }

    const data = await fetchJson<BingApiResponse>(
      'https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN',
      4500,
    )
    const items: BingWallpaperItem[] = (data?.images ?? [])
      .filter((img) => Boolean(img.urlbase || img.url))
      .map((img) => {
        const base = img.urlbase
          ? `https://cn.bing.com${img.urlbase}`
          : `https://cn.bing.com${img.url}`
        return {
          date: img.startdate || '',
          title: img.title || '必应每日壁纸',
          copyright: img.copyright || '',
          url: img.urlbase ? `${base}_1920x1080.jpg` : base,
          thumbUrl: img.urlbase ? `${base}_640x360.jpg` : base,
        }
      })

    if (items.length > 0) {
      writeLocalTtl(BING_STORAGE_KEY, items, BING_TTL_MS)
    }
    return { items }
  },

  async getWeather(params?: {
    lat?: number
    lon?: number
    name?: string
    admin1?: string
    country?: string
    refresh?: boolean
  }): Promise<WeatherForecastResponse> {
    const hasCoords =
      params?.lat !== undefined &&
      params?.lon !== undefined &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lon)

    const location: WeatherLocation = hasCoords
      ? {
          name: params?.name?.trim() || '自定义位置',
          admin1: params?.admin1?.trim() || undefined,
          country: params?.country?.trim() || undefined,
          latitude: params!.lat!,
          longitude: params!.lon!,
        }
      : FALLBACK_LOCATION

    const qwConfig = getActiveQWeatherConfig()
    const gridLat = (Math.round(location.latitude * 20) / 20).toFixed(2)
    const gridLon = (Math.round(location.longitude * 20) / 20).toFixed(2)
    const cacheKey = `${qwConfig ? 'qw' : 'om'}:${gridLat}:${gridLon}`

    if (!params?.refresh) {
      const cached = weatherCache.get(cacheKey)
      if (cached && cached.expiresAt > Date.now()) {
        return {
          ...cached.value,
          location: {
            ...cached.value.location,
            name: location.name || cached.value.location.name,
            admin1: location.admin1 ?? cached.value.location.admin1,
            country: location.country ?? cached.value.location.country,
          },
        }
      }
    }

    if (qwConfig && Date.now() > qweatherCooldownUntil) {
      const qwResult = await fetchQWeatherForecast(location, qwConfig)
      if (qwResult) {
        weatherCache.set(cacheKey, { value: qwResult, expiresAt: Date.now() + WEATHER_TTL_MS })
        return qwResult
      }
      // Key 错误 / 配额用尽 / 网络异常：短时间直接走 Open-Meteo
      qweatherCooldownUntil = Date.now() + QWEATHER_FAIL_COOLDOWN_MS
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m' +
      '&hourly=temperature_2m,precipitation_probability,weather_code' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max' +
      '&timezone=auto&forecast_days=7'

    const aqiUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${location.latitude}&longitude=${location.longitude}` +
      '&current=us_aqi,pm2_5&timezone=auto'

    const [forecast, aqi] = await Promise.all([
      fetchJson<OpenMeteoForecastResult>(forecastUrl, 5000),
      fetchJson<OpenMeteoAqiResult>(aqiUrl, 3500),
    ])

    if (!forecast?.current) {
      throw new Error('天气服务暂时不可用，请稍后重试')
    }

    const result: WeatherForecastResponse = {
      provider: 'open-meteo',
      location: {
        ...location,
        timezone: forecast.timezone || location.timezone,
      },
      updatedAt: Date.now(),
      current: {
        temperature: Math.round(forecast.current.temperature_2m ?? 0),
        apparentTemperature: Math.round(
          forecast.current.apparent_temperature ?? forecast.current.temperature_2m ?? 0,
        ),
        humidity: Math.round(forecast.current.relative_humidity_2m ?? 0),
        pressure: Math.round(forecast.current.surface_pressure ?? 1013),
        windSpeed: Math.round(forecast.current.wind_speed_10m ?? 0),
        windDirection: Math.round(forecast.current.wind_direction_10m ?? 0),
        weatherCode: forecast.current.weather_code ?? 0,
        isDay: forecast.current.is_day !== 0,
        precipitation: Number((forecast.current.precipitation ?? 0).toFixed(1)),
      },
      aqi:
        aqi?.current?.us_aqi !== undefined
          ? {
              usAqi: Math.round(aqi.current.us_aqi),
              pm25: aqi.current.pm2_5 !== undefined ? Math.round(aqi.current.pm2_5) : undefined,
            }
          : undefined,
      hourly: extractUpcoming24Hours(forecast.hourly, forecast.current.time),
      daily: extractDaily(forecast.daily),
    }

    weatherCache.set(cacheKey, { value: result, expiresAt: Date.now() + WEATHER_TTL_MS })
    return result
  },

  /** 清空内存中的天气缓存（用户切换数据源后调用） */
  clearWeatherCache(): void {
    weatherCache.clear()
    qweatherCooldownUntil = 0
  },

  async searchWeatherCity(q: string): Promise<{ items: WeatherLocation[] }> {
    const clean = q.trim()
    if (!clean || clean.length > 60) return { items: [] }

    const qwConfig = getActiveQWeatherConfig()
    if (qwConfig && Date.now() > qweatherCooldownUntil) {
      const qwItems = await fetchQWeatherCityLookup(clean, qwConfig)
      if (qwItems.length > 0) {
        return { items: qwItems }
      }
      qweatherCooldownUntil = Date.now() + QWEATHER_FAIL_COOLDOWN_MS
    }

    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=8&language=zh&format=json`
    const data = await fetchJson<OpenMeteoGeoResult>(url, 4000)
    const items: WeatherLocation[] = (data?.results ?? []).map((r) => ({
      name: r.name,
      admin1: r.admin1,
      country: r.country,
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    }))
    return { items }
  },

  async getYearHolidays(year: number): Promise<YearHolidaysResponse> {
    const safeYear =
      Number.isFinite(year) && year >= 2001 && year <= 2099 ? year : new Date().getFullYear()
    const storageKey = `${HOLIDAY_STORAGE_PREFIX}${safeYear}`
    const cached = readLocalTtl<Record<string, HolidayDayInfo>>(storageKey)
    if (cached) {
      return { year: safeYear, days: cached }
    }

    const urls = [
      `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${safeYear}.json`,
      `https://fastly.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${safeYear}.json`,
    ]

    for (const url of urls) {
      // 直接用 fetchWithTimeout 以区分「上游未发布（404）」与「网络异常」
      const res = await fetchWithTimeout(url, 3500, { Accept: 'application/json' })
      if (!res) continue
      if (res.status === 404) {
        writeLocalTtl(storageKey, {}, HOLIDAY_MISS_TTL_MS)
        return { year: safeYear, days: {} }
      }
      if (!res.ok) continue
      const json = (await res.json().catch(() => null)) as HolidayCnJson | null
      if (!json || !Array.isArray(json.days)) continue
      const days: Record<string, HolidayDayInfo> = {}
      for (const item of json.days) {
        if (!item.date || typeof item.isOffDay !== 'boolean') continue
        days[item.date] = {
          name: item.name || '',
          isRest: item.isOffDay,
          isWork: !item.isOffDay,
        }
      }
      if (Object.keys(days).length > 0) {
        writeLocalTtl(storageKey, days, HOLIDAY_TTL_MS)
      }
      return { year: safeYear, days }
    }

    return { year: safeYear, days: {} }
  },
}
