import { reactive } from 'vue'
import type { WeatherForecastResponse, WeatherLocation } from '@shared/schema'
import { api } from '@/utils/api'
import { isExtensionRuntime } from '@/utils/extension'
import { extensionApi } from '@/utils/extensionApi'

export interface WeatherWidgetConfig extends Record<string, unknown> {
  location?: WeatherLocation
  unit: 'C' | 'F'
}

export type WeatherIconKind =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunder'

export interface WeatherCodeInfo {
  label: string
  icon: WeatherIconKind
  gradient: string
  advice: string
}

const CACHE_PREFIX = 'itabs_weather_cache_v1:'
const AUTO_LOC_CACHE_KEY = 'itabs_weather_auto_loc_v1'
const CLIENT_TTL_MS = 15 * 60 * 1000 // 15 分钟
const AUTO_LOC_TTL_MS = 60 * 60 * 1000 // 自动定位结果缓存 1 小时
const DIRECT_LOCATION_ENDPOINT = 'https://base.itab.link/api/getLocation?lang=cn'

interface DirectLocationResponse {
  data?: {
    name?: string
    adm1?: string
    adm2?: string
    country?: string
    lat?: string | number
    lon?: string | number
    coords?: string
    tz?: string
  }
}

async function detectDirectLocation(forceRefresh = false): Promise<WeatherLocation | undefined> {
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(AUTO_LOC_CACHE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { expiresAt?: number; location?: WeatherLocation }
        if (parsed.location && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
          return parsed.location
        }
      }
    } catch {
      // 忽略本地缓存异常
    }
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 3000)
  try {
    const res = await fetch(DIRECT_LOCATION_ENDPOINT, {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) return undefined
    const json = (await res.json()) as DirectLocationResponse
    const d = json.data
    if (!d) return undefined

    let lat = Number(d.lat)
    let lon = Number(d.lon)
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && typeof d.coords === 'string') {
      const [lonStr, latStr] = d.coords.split(',')
      lon = Number(lonStr)
      lat = Number(latStr)
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return undefined

    const location: WeatherLocation = {
      name: (d.name || d.adm2 || d.adm1 || '').trim() || '当前位置',
      admin1: d.adm1?.trim() || undefined,
      country: d.country?.trim() || undefined,
      latitude: lat,
      longitude: lon,
      timezone: d.tz?.trim() || undefined,
    }
    try {
      localStorage.setItem(
        AUTO_LOC_CACHE_KEY,
        JSON.stringify({ expiresAt: Date.now() + AUTO_LOC_TTL_MS, location }),
      )
    } catch {
      // 忽略写入异常
    }
    return location
  } catch {
    return undefined
  } finally {
    window.clearTimeout(timer)
  }
}

interface WeatherCacheEntry {
  data: WeatherForecastResponse | null
  loading: boolean
  error: string
  fetchedAt: number
}

const storeState = reactive<Record<string, WeatherCacheEntry>>({})
const inflightMap = new Map<string, Promise<WeatherForecastResponse | null>>()

export function getLocationCacheKey(location?: WeatherLocation): string {
  if (!location) return 'auto'
  return `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`
}

function readLocalCache(key: string): WeatherForecastResponse | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WeatherForecastResponse
    if (parsed && parsed.current && Array.isArray(parsed.daily)) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

function writeLocalCache(key: string, data: WeatherForecastResponse) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data))
  } catch {
    // 忽略配额错误
  }
}

/**
 * 清空全部天气缓存（切换数据源 / 更换和风天气 Key 后调用）
 */
export function resetWeatherCache(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith(CACHE_PREFIX)) keys.push(key)
    }
    for (const key of keys) localStorage.removeItem(key)
  } catch {
    // 忽略清理异常
  }

  for (const key of Object.keys(storeState)) delete storeState[key]
  inflightMap.clear()
  if (isExtensionRuntime()) extensionApi.clearWeatherCache()
}

export function ensureWeatherEntry(location?: WeatherLocation): WeatherCacheEntry {
  const key = getLocationCacheKey(location)
  if (!storeState[key]) {
    const cached = readLocalCache(key)
    storeState[key] = {
      data: cached,
      loading: false,
      error: '',
      fetchedAt: cached?.updatedAt ?? 0,
    }
  }
  return storeState[key]
}

export async function loadWeatherData(
  location?: WeatherLocation,
  forceRefresh = false,
): Promise<WeatherForecastResponse | null> {
  const key = getLocationCacheKey(location)
  const entry = ensureWeatherEntry(location)

  if (!forceRefresh && entry.data && Date.now() - entry.fetchedAt < CLIENT_TTL_MS) {
    return entry.data
  }

  if (!forceRefresh && inflightMap.has(key)) {
    return inflightMap.get(key)!
  }

  entry.loading = true
  entry.error = ''

  const task = (async () => {
    const resolvedLocation = location ?? (await detectDirectLocation(forceRefresh))
    return api.getWeather(
      resolvedLocation
        ? {
            lat: resolvedLocation.latitude,
            lon: resolvedLocation.longitude,
            name: resolvedLocation.name,
            admin1: resolvedLocation.admin1,
            country: resolvedLocation.country,
            refresh: forceRefresh,
          }
        : { refresh: forceRefresh },
    )
  })()
    .then((res) => {
      entry.data = res
      entry.fetchedAt = Date.now()
      entry.error = ''
      writeLocalCache(key, res)
      return res
    })
    .catch((err: unknown) => {
      entry.error = err instanceof Error ? err.message : '获取天气失败'
      return entry.data
    })
    .finally(() => {
      entry.loading = false
      inflightMap.delete(key)
    })

  inflightMap.set(key, task)
  return task
}

export function formatTemp(celsius: number, unit: 'C' | 'F' = 'C'): number {
  if (unit === 'F') {
    return Math.round((celsius * 9) / 5 + 32)
  }
  return Math.round(celsius)
}

export type WeatherSceneKind =
  | 'sunny'
  | 'cloudy'
  | 'yin'
  | 'haze'
  | 'foggy'
  | 'rain'
  | 'snow'
  | 'thunder'

/**
 * 天气场景色板，取值对齐 go.itab.link 的 `weather-{kind}_d/n` 背景渐变。
 * 小组件卡片与展开弹窗共用同一套场景，随实时天气与昼夜自动切换。
 */
const SCENE_GRADIENTS: Record<string, string> = {
  sunny_d: 'linear-gradient(35deg, #154280 30%, #335693 52%, #a8b3d2 100%)',
  sunny_n: 'linear-gradient(45deg, #000012 20%, #1b2237 60%, #29334e 100%)',
  cloudy_d: 'linear-gradient(35deg, #054989 30%, #2f7bb6 68%, #72ade0 100%)',
  cloudy_n: 'linear-gradient(35deg, #191a2e 30%, #333a52 64%, #4c5f7f 100%)',
  yin_d: 'linear-gradient(35deg, #354564 30%, #4c5f7f 62%, #8b9bb8 100%)',
  yin_n: 'linear-gradient(45deg, #211e22 20%, #2b2c30 62%, #383a3e 100%)',
  haze_d: 'linear-gradient(45deg, #8d8882 20%, #a5a099 55%, #bbb7af 100%)',
  haze_n: 'linear-gradient(45deg, #1b1712 20%, #3a312c 62%, #5b4c49 100%)',
  foggy_d: 'linear-gradient(45deg, #789fb8 20%, #6e93ac 58%, #6386a3 100%)',
  foggy_n: 'linear-gradient(45deg, #6c7682 20%, #5f6a76 60%, #535d69 100%)',
  rain_d: 'linear-gradient(35deg, #16324f 8%, #2f6285 55%, #6f9cb8 100%)',
  rain_n: 'linear-gradient(45deg, #0b1a2b 10%, #1c3448 60%, #33566d 100%)',
  snow_d: 'linear-gradient(35deg, #47566b 0%, #7d93a9 45%, #c6d6e2 100%)',
  snow_n: 'linear-gradient(45deg, #101a26 12%, #26394c 62%, #4b6a80 100%)',
  thunder_d: 'linear-gradient(35deg, #141a2b 5%, #2a3a5c 55%, #4a5578 100%)',
  thunder_n: 'linear-gradient(45deg, #05070f 8%, #161f36 60%, #2a3350 100%)',
}

/** 各场景的云量强度（0~1），用于卡片与弹窗的云层叠化 */
const SCENE_CLOUD: Record<WeatherSceneKind, number> = {
  sunny: 0.18,
  cloudy: 0.58,
  yin: 0.84,
  haze: 0.5,
  foggy: 0.38,
  rain: 0.72,
  snow: 0.8,
  thunder: 0.94,
}

function sceneGradient(kind: WeatherSceneKind, isDay: boolean): string {
  return SCENE_GRADIENTS[`${kind}_${isDay ? 'd' : 'n'}`] ?? SCENE_GRADIENTS.cloudy_d
}

function resolveSceneKind(code: number): WeatherSceneKind {
  if (code <= 1) return 'sunny'
  if (code === 2) return 'cloudy'
  if (code === 3) return 'yin'
  if (code === 45) return 'foggy'
  if (code === 48) return 'haze'
  if (code >= 51 && code <= 57) return 'rain'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code === 85 || code === 86) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code >= 95) return 'thunder'
  return 'cloudy'
}

function resolveRainLevel(code: number): 0 | 1 | 2 | 3 {
  if (code >= 95) return 2
  if (code >= 51 && code <= 57) return code >= 56 ? 2 : 1
  if (code === 61 || code === 80) return 2
  if (code === 63 || code === 65 || code === 81 || code === 82) return 3
  if (code === 66 || code === 67) return 2
  return 0
}

function resolveSnowLevel(code: number): 0 | 1 | 2 {
  if (code === 71 || code === 85) return 1
  if ((code >= 73 && code <= 77) || code === 86) return 2
  return 0
}

export interface WeatherSceneInfo {
  kind: WeatherSceneKind
  /** 场景键名，如 sunny_d / rain_n，与 go.itab.link 的背景类保持一致 */
  key: string
  isDay: boolean
  gradient: string
  cloud: number
  rain: 0 | 1 | 2 | 3
  snow: 0 | 1 | 2
  fog: number
  flash: boolean
}

/**
 * 由实时天气码解析出背景场景：渐变、云量、雨雪强度、雾霾与雷电闪光
 */
export function describeWeatherScene(code: number, isDay = true): WeatherSceneInfo {
  const kind = resolveSceneKind(code)
  return {
    kind,
    key: `${kind}_${isDay ? 'd' : 'n'}`,
    isDay,
    gradient: describeWeatherCode(code, isDay).gradient,
    cloud: SCENE_CLOUD[kind],
    rain: resolveRainLevel(code),
    snow: resolveSnowLevel(code),
    fog: kind === 'foggy' ? 0.8 : kind === 'haze' ? 0.62 : 0,
    flash: kind === 'thunder',
  }
}

export function describeWeatherCode(code: number, isDay = true): WeatherCodeInfo {
  if (code === 0) {
    return {
      label: '晴',
      icon: isDay ? 'clear-day' : 'clear-night',
      gradient: sceneGradient('sunny', isDay),
      advice: isDay ? '天气晴朗通透，适合户外活动，注意防晒补水。' : '夜空晴朗，气温略有下降，夜间出行注意添衣。',
    }
  }
  if (code === 1 || code === 2) {
    return {
      label: code === 1 ? '少云' : '多云',
      icon: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night',
      gradient: sceneGradient('cloudy', isDay),
      advice: '云量适中体感舒适，早晚温差较明显，建议洋葱式穿搭。',
    }
  }
  if (code === 3) {
    return {
      label: '阴',
      icon: 'cloudy',
      gradient: sceneGradient('yin', isDay),
      advice: '天空阴沉光线偏暗，空气略显凉意，适合室内专注工作。',
    }
  }
  if (code === 45 || code === 48) {
    return {
      label: code === 48 ? '霾' : '雾',
      icon: 'fog',
      gradient: sceneGradient(code === 48 ? 'haze' : 'foggy', isDay),
      advice: '能见度较低，驾车或骑行请减速慢行并开启雾灯。',
    }
  }
  if (code >= 51 && code <= 57) {
    return {
      label: '毛毛雨',
      icon: 'drizzle',
      gradient: sceneGradient('rain', isDay),
      advice: '伴有细微降水，路面略湿滑，建议随身携带晴雨伞。',
    }
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    const heavy = code === 65 || code === 82
    return {
      label: heavy ? '大雨' : code === 63 || code === 81 ? '中雨' : '小雨',
      icon: 'rain',
      gradient: sceneGradient('rain', isDay),
      advice: heavy ? '雨势较大，外出请备好雨具并注意交通安全。' : '有降雨过程，出门记得带伞，注意防滑保暖。',
    }
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      label: code === 75 || code === 86 ? '大雪' : '降雪',
      icon: 'snow',
      gradient: sceneGradient('snow', isDay),
      advice: '降雪天气气温偏低，注意防寒保暖与路面结冰。',
    }
  }
  if (code >= 95) {
    return {
      label: '雷阵雨',
      icon: 'thunder',
      gradient: sceneGradient('thunder', isDay),
      advice: '雷雨天气请尽量减少外出，注意防雷避雨与大风。',
    }
  }
  return {
    label: '多云',
    icon: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night',
    gradient: sceneGradient('cloudy', isDay),
    advice: '天气平稳，祝你今天心情愉快。',
  }
}

export function describeAqi(usAqi?: number): { label: string; badgeClass: string } {
  if (usAqi === undefined || !Number.isFinite(usAqi)) {
    return { label: '良好', badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/35' }
  }
  if (usAqi <= 50) return { label: '优', badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/35' }
  if (usAqi <= 100) return { label: '良', badgeClass: 'bg-lime-500/25 text-lime-200 border-lime-400/35' }
  if (usAqi <= 150) return { label: '轻度', badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/35' }
  if (usAqi <= 200) return { label: '中度', badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/35' }
  return { label: '重度', badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/35' }
}

export function describeWindDirection(deg: number): string {
  const dirs = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风']
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return dirs[idx]
}

export function formatShortWeekday(dateStr: string, index: number): string {
  if (index === 0) return '今天'
  if (index === 1) return '明天'
  const d = new Date(`${dateStr}T00:00:00`)
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return Number.isNaN(d.getTime()) ? dateStr.slice(5) : names[d.getDay()]
}

export const PREVIEW_WEATHER_FALLBACK: WeatherForecastResponse = {
  location: {
    name: '北京',
    admin1: '北京市',
    country: '中国',
    latitude: 39.9042,
    longitude: 116.4074,
  },
  updatedAt: Date.now(),
  current: {
    temperature: 18,
    apparentTemperature: 17,
    humidity: 46,
    pressure: 1018,
    windSpeed: 12,
    windDirection: 135,
    weatherCode: 2,
    isDay: true,
    precipitation: 0,
  },
  aqi: {
    usAqi: 42,
    pm25: 14,
  },
  hourly: Array.from({ length: 24 }, (_, idx) => ({
    time: `2026-01-01T${String((8 + idx) % 24).padStart(2, '0')}:00`,
    temperature: Math.round(14 + Math.sin((idx / 24) * Math.PI) * 8),
    weatherCode: idx % 5 === 0 ? 0 : 2,
    precipitationProbability: idx % 4 === 0 ? 10 : 0,
  })),
  daily: [
    { date: '2026-12-09', weatherCode: 2, tempMax: 21, tempMin: 11, precipitationProbabilityMax: 10 },
    { date: '2026-12-10', weatherCode: 0, tempMax: 23, tempMin: 12, precipitationProbabilityMax: 0 },
    { date: '2026-12-11', weatherCode: 1, tempMax: 20, tempMin: 10, precipitationProbabilityMax: 15 },
    { date: '2026-12-12', weatherCode: 61, tempMax: 16, tempMin: 9, precipitationProbabilityMax: 65 },
    { date: '2026-12-13', weatherCode: 3, tempMax: 17, tempMin: 8, precipitationProbabilityMax: 20 },
    { date: '2026-12-14', weatherCode: 0, tempMax: 22, tempMin: 10, precipitationProbabilityMax: 5 },
    { date: '2026-12-15', weatherCode: 2, tempMax: 21, tempMin: 11, precipitationProbabilityMax: 10 },
  ],
}
