import type {
  WeatherDailyItem,
  WeatherForecastResponse,
  WeatherHourlyItem,
  WeatherLocation,
} from './schema'

/**
 * 和风天气（QWeather）通用实现：
 * - Cloudflare Worker 使用服务端环境变量 `QWEATHER_KEY` / `QWEATHER_API_HOST`；
 * - 浏览器扩展使用用户在本机设置的 Key / Host（存于 localStorage，仅保存在用户自己设备上）。
 * 未配置时由调用方回退免费的 Open-Meteo。
 */
export interface QWeatherConfig {
  key: string
  host: string
  geoHost: string
}

export interface QWeatherRequestOptions {
  /** 单次请求超时（毫秒），默认 4500 */
  timeoutMs?: number
  /** 自定义 User-Agent；浏览器环境下该头部会被忽略，仅 Worker 生效 */
  userAgent?: string
}

const DEFAULT_HOST = 'devapi.qweather.com'
const DEFAULT_GEO_HOST = 'geoapi.qweather.com'

interface QWeatherGeoResult {
  code?: string
  location?: Array<{
    name?: string
    adm1?: string
    adm2?: string
    country?: string
    lat?: string
    lon?: string
    tz?: string
  }>
}

interface QWeatherNowResult {
  code?: string
  now?: {
    obsTime?: string
    temp?: string
    feelsLike?: string
    icon?: string
    wind360?: string
    windSpeed?: string
    humidity?: string
    precip?: string
    pressure?: string
  }
}

interface QWeatherHourlyResult {
  code?: string
  hourly?: Array<{
    fxTime?: string
    temp?: string
    icon?: string
    pop?: string
  }>
}

interface QWeatherDailyResult {
  code?: string
  daily?: Array<{
    fxDate?: string
    sunrise?: string
    sunset?: string
    tempMax?: string
    tempMin?: string
    iconDay?: string
    precip?: string
  }>
}

interface QWeatherAirResult {
  code?: string
  now?: {
    aqi?: string
    pm2p5?: string
  }
}

/**
 * 规范化 API Host：允许用户填 `https://xxx.qweatherapi.com/` 这类写法，统一去掉协议与尾斜杠
 */
export function normalizeQWeatherHost(rawHost?: string): string {
  return (rawHost || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
}

/**
 * 由 Key 与可选 Host 解析出完整配置；Key 为空返回 null（表示改用 Open-Meteo）
 */
export function resolveQWeatherConfig(key?: string, host?: string): QWeatherConfig | null {
  const cleanKey = (key || '').trim()
  if (!cleanKey) return null

  const cleanHost = normalizeQWeatherHost(host)
  if (cleanHost) {
    return { key: cleanKey, host: cleanHost, geoHost: cleanHost }
  }
  return { key: cleanKey, host: DEFAULT_HOST, geoHost: DEFAULT_GEO_HOST }
}

async function requestJson<T>(
  url: string,
  apiKey: string,
  options?: QWeatherRequestOptions,
): Promise<T | null> {
  const timeoutMs = options?.timeoutMs ?? 4500
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-QW-Api-Key': apiKey,
    }
    // 浏览器会忽略 User-Agent（forbidden header），仅 Worker 侧生效
    if (options?.userAgent) {
      headers['User-Agent'] = options.userAgent
    }
    const res = await fetch(url, { signal: controller.signal, headers })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 将和风天气图标码映射至统一 WMO 天气码，保证前端卡片图标/文案/背景完全一致
 */
export function mapQWeatherIconToWmo(iconStr?: string): { code: number; isNightIcon: boolean } {
  const n = Number.parseInt(iconStr || '101', 10)
  if (!Number.isFinite(n)) return { code: 2, isNightIcon: false }

  const isNightIcon =
    n === 150 || n === 151 || n === 152 || n === 153 || n === 350 || n === 351 || n === 456 || n === 457
  if (n === 100 || n === 150) return { code: 0, isNightIcon }
  if (n === 102 || n === 152) return { code: 1, isNightIcon }
  if (n === 101 || n === 103 || n === 151 || n === 153) return { code: 2, isNightIcon }
  if (n === 104) return { code: 3, isNightIcon: false }
  if (n === 302 || n === 303 || n === 304) return { code: 95, isNightIcon }
  if (n === 309) return { code: 51, isNightIcon }
  if (n === 307 || n === 308 || n === 310 || n === 311 || n === 312 || n === 316 || n === 317 || n === 318) {
    return { code: 65, isNightIcon }
  }
  if (n === 306 || n === 315) return { code: 63, isNightIcon }
  if (n >= 300 && n <= 399) return { code: 61, isNightIcon }
  if (n === 402 || n === 403 || n === 409 || n === 410) return { code: 75, isNightIcon }
  if (n >= 400 && n <= 499) return { code: 71, isNightIcon }
  if (n >= 500 && n <= 515) return { code: 45, isNightIcon: false }
  return { code: 2, isNightIcon }
}

/**
 * 城市搜索（GeoAPI）；失败返回空数组，由调用方回退 Open-Meteo Geocoding
 */
export async function fetchQWeatherCityLookup(
  query: string,
  config: QWeatherConfig,
  options?: QWeatherRequestOptions,
): Promise<WeatherLocation[]> {
  const clean = query.trim()
  if (!clean) return []

  const url = `https://${config.geoHost}/geo/v2/city/lookup?location=${encodeURIComponent(clean)}&number=8&lang=zh`
  const data = await requestJson<QWeatherGeoResult>(url, config.key, {
    ...options,
    timeoutMs: options?.timeoutMs ?? 4000,
  })
  if (data?.code !== '200' || !Array.isArray(data.location)) return []

  return data.location
    .map((r) => ({
      name: r.name || '',
      admin1: r.adm1 || r.adm2,
      country: r.country,
      latitude: Number(r.lat),
      longitude: Number(r.lon),
      timezone: r.tz,
    }))
    .filter((r) => Boolean(r.name) && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
}

/**
 * 实时天气 + 24 小时 + 7 日 + 空气质量；实时接口失败返回 null，由调用方回退 Open-Meteo
 */
export async function fetchQWeatherForecast(
  location: WeatherLocation,
  config: QWeatherConfig,
  options?: QWeatherRequestOptions,
): Promise<WeatherForecastResponse | null> {
  const locParam = `${location.longitude.toFixed(2)},${location.latitude.toFixed(2)}`
  const base = `https://${config.host}`

  const [nowRes, hourlyRes, dailyRes, airRes] = await Promise.all([
    requestJson<QWeatherNowResult>(`${base}/v7/weather/now?location=${locParam}&lang=zh`, config.key, {
      ...options,
      timeoutMs: options?.timeoutMs ?? 4500,
    }),
    requestJson<QWeatherHourlyResult>(`${base}/v7/weather/24h?location=${locParam}&lang=zh`, config.key, {
      ...options,
      timeoutMs: options?.timeoutMs ?? 4500,
    }),
    requestJson<QWeatherDailyResult>(`${base}/v7/weather/7d?location=${locParam}&lang=zh`, config.key, {
      ...options,
      timeoutMs: options?.timeoutMs ?? 4500,
    }),
    requestJson<QWeatherAirResult>(`${base}/v7/air/now?location=${locParam}&lang=zh`, config.key, {
      ...options,
      timeoutMs: options?.timeoutMs ?? 3500,
    }),
  ])

  if (nowRes?.code !== '200' || !nowRes.now) {
    return null
  }

  const nowIcon = mapQWeatherIconToWmo(nowRes.now.icon)
  const hourly: WeatherHourlyItem[] = (hourlyRes?.hourly ?? []).slice(0, 24).map((h) => ({
    time: (h.fxTime || '').slice(0, 16),
    temperature: Math.round(Number(h.temp) || 0),
    weatherCode: mapQWeatherIconToWmo(h.icon).code,
    precipitationProbability: Math.round(Number(h.pop) || 0),
  }))

  const daily: WeatherDailyItem[] = (dailyRes?.daily ?? []).slice(0, 7).map((d) => ({
    date: d.fxDate || '',
    weatherCode: mapQWeatherIconToWmo(d.iconDay).code,
    tempMax: Math.round(Number(d.tempMax) || 0),
    tempMin: Math.round(Number(d.tempMin) || 0),
    precipitationProbabilityMax:
      Number(d.precip) > 0 ? Math.min(90, Math.round(Number(d.precip) * 15)) : 0,
    sunrise: d.fxDate && d.sunrise ? `${d.fxDate}T${d.sunrise}` : undefined,
    sunset: d.fxDate && d.sunset ? `${d.fxDate}T${d.sunset}` : undefined,
  }))

  const aqiVal = airRes?.code === '200' ? Number(airRes.now?.aqi) : Number.NaN
  const pm25Val = airRes?.code === '200' ? Number(airRes.now?.pm2p5) : Number.NaN

  return {
    provider: 'qweather',
    location,
    updatedAt: Date.now(),
    current: {
      temperature: Math.round(Number(nowRes.now.temp) || 0),
      apparentTemperature: Math.round(Number(nowRes.now.feelsLike) || Number(nowRes.now.temp) || 0),
      humidity: Math.round(Number(nowRes.now.humidity) || 0),
      pressure: Math.round(Number(nowRes.now.pressure) || 1013),
      windSpeed: Math.round(Number(nowRes.now.windSpeed) || 0),
      windDirection: Math.round(Number(nowRes.now.wind360) || 0),
      weatherCode: nowIcon.code,
      isDay: !nowIcon.isNightIcon,
      precipitation: Number((Number(nowRes.now.precip) || 0).toFixed(1)),
    },
    aqi: Number.isFinite(aqiVal)
      ? {
          usAqi: Math.round(aqiVal),
          pm25: Number.isFinite(pm25Val) ? Math.round(pm25Val) : undefined,
        }
      : undefined,
    hourly,
    daily,
  }
}
