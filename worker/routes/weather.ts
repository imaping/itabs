import { Hono } from 'hono'
import type { WeatherDailyItem, WeatherForecastResponse, WeatherHourlyItem, WeatherLocation } from '@shared/schema'
import type { AppEnv, WorkerBindings } from '../types'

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

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 4500,
  extraHeaders?: Record<string, string>,
): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'itabs-Weather/1.0',
        Accept: 'application/json',
        ...extraHeaders,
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

function getQWeatherConfig(env: WorkerBindings): { key: string; host: string; geoHost: string } | null {
  const key = env.QWEATHER_KEY?.trim()
  if (!key) return null

  const rawHost = env.QWEATHER_API_HOST?.trim()
  if (rawHost) {
    const clean = rawHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    return { key, host: clean, geoHost: clean }
  }
  return {
    key,
    host: 'devapi.qweather.com',
    geoHost: 'geoapi.qweather.com',
  }
}

/**
 * 将和风天气图标码映射至统一 WMO 天气码，保证前端卡片图标/文案/背景完全一致
 */
function mapQWeatherIconToWmo(iconStr?: string): { code: number; isNightIcon: boolean } {
  const n = Number.parseInt(iconStr || '101', 10)
  if (!Number.isFinite(n)) return { code: 2, isNightIcon: false }

  const isNightIcon = n === 150 || n === 151 || n === 152 || n === 153 || n === 350 || n === 351 || n === 456 || n === 457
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

async function fetchFromQWeather(
  location: WeatherLocation,
  qw: { key: string; host: string },
): Promise<WeatherForecastResponse | null> {
  const locParam = `${location.longitude.toFixed(2)},${location.latitude.toFixed(2)}`
  const headers = { 'X-QW-Api-Key': qw.key }
  const base = `https://${qw.host}`

  const [nowRes, hourlyRes, dailyRes, airRes] = await Promise.all([
    fetchJsonWithTimeout<QWeatherNowResult>(`${base}/v7/weather/now?location=${locParam}&lang=zh`, 4500, headers),
    fetchJsonWithTimeout<QWeatherHourlyResult>(`${base}/v7/weather/24h?location=${locParam}&lang=zh`, 4500, headers),
    fetchJsonWithTimeout<QWeatherDailyResult>(`${base}/v7/weather/7d?location=${locParam}&lang=zh`, 4500, headers),
    fetchJsonWithTimeout<QWeatherAirResult>(`${base}/v7/air/now?location=${locParam}&lang=zh`, 3500, headers),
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
    precipitationProbabilityMax: Number(d.precip) > 0 ? Math.min(90, Math.round(Number(d.precip) * 15)) : 0,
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

async function fetchFromOpenMeteo(location: WeatherLocation): Promise<WeatherForecastResponse | null> {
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

  if (!forecast?.current) return null

  return {
    provider: 'open-meteo',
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
}

export const weatherRoutes = new Hono<AppEnv>()

weatherRoutes.get('/search', async (c) => {
  const q = c.req.query('q')?.trim() || ''
  if (!q || q.length > 60) {
    return c.json({ items: [] as WeatherLocation[] })
  }

  const qw = getQWeatherConfig(c.env)
  const provider = qw ? 'qw' : 'om'
  const cacheKey = `weather:geo:${provider}:${q.toLowerCase()}`
  const cached = await c.env.CACHE.get<WeatherLocation[]>(cacheKey, 'json')
  if (cached) {
    c.header('X-Weather-Provider', qw ? 'qweather' : 'open-meteo')
    return c.json({ items: cached })
  }

  let items: WeatherLocation[] = []
  let actualProvider: 'qweather' | 'open-meteo' = 'open-meteo'

  if (qw) {
    const qwUrl = `https://${qw.geoHost}/geo/v2/city/lookup?location=${encodeURIComponent(q)}&number=8&lang=zh`
    const data = await fetchJsonWithTimeout<QWeatherGeoResult>(qwUrl, 4000, { 'X-QW-Api-Key': qw.key })
    if (data?.code === '200' && Array.isArray(data.location)) {
      actualProvider = 'qweather'
      items = data.location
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
  }

  if (items.length === 0) {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=zh&format=json`
    const data = await fetchJsonWithTimeout<OpenMeteoGeoResult>(omUrl, 4000)
    items = (data?.results ?? []).map((r) => ({
      name: r.name,
      admin1: r.admin1,
      country: r.country,
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    }))
  }

  if (items.length > 0) {
    await c.env.CACHE.put(cacheKey, JSON.stringify(items), {
      expirationTtl: GEO_CACHE_TTL_SECONDS,
    })
  }

  c.header('X-Weather-Provider', actualProvider)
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

  const qw = getQWeatherConfig(c.env)
  const provider = qw ? 'qw' : 'om'
  const gridLat = (Math.round(location.latitude * 20) / 20).toFixed(2)
  const gridLon = (Math.round(location.longitude * 20) / 20).toFixed(2)
  const cacheKey = `weather:${provider}:v1:${gridLat}:${gridLon}`

  if (!forceRefresh) {
    const cached = await c.env.CACHE.get<WeatherForecastResponse>(cacheKey, 'json')
    if (cached) {
      c.header('X-Weather-Provider', cached.provider || (qw ? 'qweather' : 'open-meteo'))
      c.header('X-Weather-Cache', 'HIT')
      return c.json({
        ...cached,
        provider: cached.provider || (qw ? 'qweather' : 'open-meteo'),
        location: {
          ...cached.location,
          name: location.name || cached.location.name,
          admin1: location.admin1 ?? cached.location.admin1,
          country: location.country ?? cached.location.country,
        },
      })
    }
  }

  let payload: WeatherForecastResponse | null = null
  let qweatherFailed = false
  if (qw) {
    payload = await fetchFromQWeather(location, qw)
    if (!payload) qweatherFailed = true
  }
  if (!payload) {
    payload = await fetchFromOpenMeteo(location)
  }

  if (!payload) {
    return c.json({ error: '天气服务暂时不可用，请稍后重试' }, 502)
  }

  if (!qweatherFailed) {
    await c.env.CACHE.put(cacheKey, JSON.stringify(payload), {
      expirationTtl: FORECAST_CACHE_TTL_SECONDS,
    })
  }

  c.header('X-Weather-Provider', payload.provider || 'open-meteo')
  c.header('X-Weather-Cache', 'MISS')
  if (qweatherFailed) {
    c.header('X-Weather-Fallback', 'qweather-failed')
  }
  return c.json(payload)
})
