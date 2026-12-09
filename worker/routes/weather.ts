import { Hono } from 'hono'
import type { WeatherDailyItem, WeatherForecastResponse, WeatherHourlyItem, WeatherLocation } from '@shared/schema'
import type { AppEnv } from '../types'

const FORECAST_CACHE_TTL_SECONDS = 60 * 20 // 20 分钟
const GEO_CACHE_TTL_SECONDS = 60 * 60 * 24 // 24 小时

const FALLBACK_LOCATION: WeatherLocation = {
  name: '北京',
  admin1: '北京市',
  country: '中国',
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: 'Asia/Shanghai',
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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MyTab-Weather/1.0',
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function readLocationFromCf(rawRequest: Request): WeatherLocation {
  const cf = (rawRequest as unknown as { cf?: Record<string, unknown> }).cf
  if (!cf) return FALLBACK_LOCATION

  const lat = Number(cf.latitude)
  const lon = Number(cf.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return FALLBACK_LOCATION
  }

  const city = typeof cf.city === 'string' && cf.city.trim() ? cf.city.trim() : ''
  const region = typeof cf.region === 'string' && cf.region.trim() ? cf.region.trim() : undefined
  const country = typeof cf.country === 'string' && cf.country.trim() ? cf.country.trim() : undefined
  const timezone = typeof cf.timezone === 'string' && cf.timezone.trim() ? cf.timezone.trim() : undefined

  return {
    name: city || region || FALLBACK_LOCATION.name,
    admin1: region,
    country,
    latitude: lat,
    longitude: lon,
    timezone,
  }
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

  // 找到最接近当前小时的起始下标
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

export const weatherRoutes = new Hono<AppEnv>()

weatherRoutes.get('/search', async (c) => {
  const q = c.req.query('q')?.trim() || ''
  if (!q || q.length > 60) {
    return c.json({ items: [] as WeatherLocation[] })
  }

  const cacheKey = `weather:geo:${q.toLowerCase()}`
  const cached = await c.env.CACHE.get<WeatherLocation[]>(cacheKey, 'json')
  if (cached) {
    return c.json({ items: cached })
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=zh&format=json`
  const data = await fetchJsonWithTimeout<OpenMeteoGeoResult>(url, 4000)
  const items: WeatherLocation[] = (data?.results ?? []).map((r) => ({
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
  }))

  if (items.length > 0) {
    await c.env.CACHE.put(cacheKey, JSON.stringify(items), {
      expirationTtl: GEO_CACHE_TTL_SECONDS,
    })
  }

  return c.json({ items })
})

weatherRoutes.get('/current', async (c) => {
  const latRaw = c.req.query('lat')
  const lonRaw = c.req.query('lon')
  const nameRaw = c.req.query('name')?.trim()
  const admin1Raw = c.req.query('admin1')?.trim()
  const countryRaw = c.req.query('country')?.trim()
  const forceRefresh = c.req.query('refresh') === '1'

  let location: WeatherLocation
  const parsedLat = latRaw !== undefined ? Number(latRaw) : Number.NaN
  const parsedLon = lonRaw !== undefined ? Number(lonRaw) : Number.NaN

  if (
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLon) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLon >= -180 &&
    parsedLon <= 180
  ) {
    location = {
      name: nameRaw || '自定义位置',
      admin1: admin1Raw || undefined,
      country: countryRaw || undefined,
      latitude: parsedLat,
      longitude: parsedLon,
    }
  } else {
    location = readLocationFromCf(c.req.raw)
  }

  // 经纬度四舍五入至 0.05 度以提高缓存命中率
  const gridLat = (Math.round(location.latitude * 20) / 20).toFixed(2)
  const gridLon = (Math.round(location.longitude * 20) / 20).toFixed(2)
  const cacheKey = `weather:v1:${gridLat}:${gridLon}`

  if (!forceRefresh) {
    const cached = await c.env.CACHE.get<WeatherForecastResponse>(cacheKey, 'json')
    if (cached) {
      return c.json({
        ...cached,
        location: {
          ...cached.location,
          name: location.name || cached.location.name,
          admin1: location.admin1 ?? cached.location.admin1,
          country: location.country ?? cached.location.country,
        },
      })
    }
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
    fetchJsonWithTimeout<OpenMeteoForecastResult>(forecastUrl, 5000),
    fetchJsonWithTimeout<OpenMeteoAqiResult>(aqiUrl, 3500),
  ])

  if (!forecast?.current) {
    return c.json({ error: '天气服务暂时不可用，请稍后重试' }, 502)
  }

  const payload: WeatherForecastResponse = {
    location: {
      ...location,
      timezone: forecast.timezone || location.timezone,
    },
    updatedAt: Date.now(),
    current: {
      temperature: Math.round(forecast.current.temperature_2m ?? 0),
      apparentTemperature: Math.round(forecast.current.apparent_temperature ?? forecast.current.temperature_2m ?? 0),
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

  await c.env.CACHE.put(cacheKey, JSON.stringify(payload), {
    expirationTtl: FORECAST_CACHE_TTL_SECONDS,
  })

  return c.json(payload)
})
