export interface CityOption {
  id: string
  name: string
  country: string
  tz: string
  /** 常用别名，便于搜索（如「旧金山 / 硅谷」） */
  aliases?: string[]
}

/** 内置常用城市（时区取自 IANA，无需任何网络请求即可换算） */
export const WORLD_CITIES: readonly CityOption[] = [
  { id: 'beijing', name: '北京', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'shanghai', name: '上海', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'guangzhou', name: '广州', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'shenzhen', name: '深圳', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'chengdu', name: '成都', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'xian', name: '西安', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'hangzhou', name: '杭州', country: '中国', tz: 'Asia/Shanghai' },
  { id: 'hongkong', name: '香港', country: '中国', tz: 'Asia/Hong_Kong' },
  { id: 'taipei', name: '台北', country: '中国', tz: 'Asia/Taipei' },
  { id: 'tokyo', name: '东京', country: '日本', tz: 'Asia/Tokyo' },
  { id: 'osaka', name: '大阪', country: '日本', tz: 'Asia/Tokyo' },
  { id: 'seoul', name: '首尔', country: '韩国', tz: 'Asia/Seoul' },
  { id: 'singapore', name: '新加坡', country: '新加坡', tz: 'Asia/Singapore' },
  { id: 'bangkok', name: '曼谷', country: '泰国', tz: 'Asia/Bangkok' },
  { id: 'hochiminh', name: '胡志明市', country: '越南', tz: 'Asia/Ho_Chi_Minh' },
  { id: 'jakarta', name: '雅加达', country: '印尼', tz: 'Asia/Jakarta' },
  { id: 'newdelhi', name: '新德里', country: '印度', tz: 'Asia/Kolkata' },
  { id: 'dubai', name: '迪拜', country: '阿联酋', tz: 'Asia/Dubai' },
  { id: 'moscow', name: '莫斯科', country: '俄罗斯', tz: 'Europe/Moscow' },
  { id: 'istanbul', name: '伊斯坦布尔', country: '土耳其', tz: 'Europe/Istanbul' },
  { id: 'london', name: '伦敦', country: '英国', tz: 'Europe/London' },
  { id: 'paris', name: '巴黎', country: '法国', tz: 'Europe/Paris' },
  { id: 'berlin', name: '柏林', country: '德国', tz: 'Europe/Berlin' },
  { id: 'amsterdam', name: '阿姆斯特丹', country: '荷兰', tz: 'Europe/Amsterdam' },
  { id: 'zurich', name: '苏黎世', country: '瑞士', tz: 'Europe/Zurich' },
  { id: 'rome', name: '罗马', country: '意大利', tz: 'Europe/Rome' },
  { id: 'madrid', name: '马德里', country: '西班牙', tz: 'Europe/Madrid' },
  { id: 'stockholm', name: '斯德哥尔摩', country: '瑞典', tz: 'Europe/Stockholm' },
  { id: 'newyork', name: '纽约', country: '美国', tz: 'America/New_York' },
  { id: 'losangeles', name: '洛杉矶', country: '美国', tz: 'America/Los_Angeles' },
  {
    id: 'sanfrancisco',
    name: '旧金山',
    country: '美国',
    tz: 'America/Los_Angeles',
    aliases: ['硅谷', 'Saint Francisco'],
  },
  { id: 'seattle', name: '西雅图', country: '美国', tz: 'America/Los_Angeles' },
  { id: 'chicago', name: '芝加哥', country: '美国', tz: 'America/Chicago' },
  { id: 'toronto', name: '多伦多', country: '加拿大', tz: 'America/Toronto' },
  { id: 'vancouver', name: '温哥华', country: '加拿大', tz: 'America/Vancouver' },
  { id: 'mexicocity', name: '墨西哥城', country: '墨西哥', tz: 'America/Mexico_City' },
  { id: 'saopaulo', name: '圣保罗', country: '巴西', tz: 'America/Sao_Paulo' },
  { id: 'buenosaires', name: '布宜诺斯艾利斯', country: '阿根廷', tz: 'America/Argentina/Buenos_Aires' },
  { id: 'sydney', name: '悉尼', country: '澳大利亚', tz: 'Australia/Sydney' },
  { id: 'melbourne', name: '墨尔本', country: '澳大利亚', tz: 'Australia/Melbourne' },
  { id: 'auckland', name: '奥克兰', country: '新西兰', tz: 'Pacific/Auckland' },
  { id: 'honolulu', name: '檀香山', country: '美国', tz: 'Pacific/Honolulu' },
  { id: 'cairo', name: '开罗', country: '埃及', tz: 'Africa/Cairo' },
  { id: 'johannesburg', name: '约翰内斯堡', country: '南非', tz: 'Africa/Johannesburg' },
  { id: 'lagos', name: '拉各斯', country: '尼日利亚', tz: 'Africa/Lagos' },
] as const

export const WORLD_CLOCK_MAX_CITIES = 6

export type WorldClockThemeId = 'glass' | 'dark' | 'light'

export interface WorldClockWidgetConfig extends Record<string, unknown> {
  /** 城市 id 列表（最多 6 个） */
  cities: string[]
  hour24: boolean
  showSeconds: boolean
  showDate: boolean
  theme: WorldClockThemeId
}

export const WORLD_CLOCK_THEMES: Record<
  WorldClockThemeId,
  { name: string; shell: string; muted: string; accent: string }
> = {
  glass: {
    name: '毛玻璃',
    shell: 'bg-slate-900/45 text-white backdrop-blur-xl',
    muted: 'text-white/60',
    accent: '#67e8f9',
  },
  dark: {
    name: '墨黑',
    shell: 'bg-gradient-to-br from-slate-900 to-slate-800 text-slate-100',
    muted: 'text-slate-400',
    accent: '#38bdf8',
  },
  light: {
    name: '素白',
    shell: 'bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#6366f1',
  },
}

export const WORLD_CLOCK_DEFAULT_CITIES = ['beijing', 'losangeles', 'newyork', 'paris'] as const

const CITY_MAP = new Map(WORLD_CITIES.map((city) => [city.id, city]))

export function getCity(id: string): CityOption | undefined {
  return CITY_MAP.get(id)
}

export function resolveCities(ids: string[]): CityOption[] {
  const seen = new Set<string>()
  const out: CityOption[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    const city = CITY_MAP.get(id)
    if (!city) continue
    seen.add(id)
    out.push(city)
    if (out.length >= WORLD_CLOCK_MAX_CITIES) break
  }
  return out
}

export function searchCities(keyword: string): CityOption[] {
  const q = keyword.trim().toLowerCase()
  if (!q) return [...WORLD_CITIES]
  return WORLD_CITIES.filter((city) => {
    const haystack = [city.name, city.country, city.tz, ...(city.aliases ?? [])]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}

export function normalizeWorldClockConfig(
  raw: Record<string, unknown>,
): WorldClockWidgetConfig {
  // 注意：空数组是用户主动删光城市的合法状态，不恢复默认城市
  const cities = Array.isArray(raw.cities)
    ? resolveCities(raw.cities.filter((item): item is string => typeof item === 'string'))
    : resolveCities([...WORLD_CLOCK_DEFAULT_CITIES])
  const theme: WorldClockThemeId =
    typeof raw.theme === 'string' && raw.theme in WORLD_CLOCK_THEMES
      ? (raw.theme as WorldClockThemeId)
      : 'glass'
  return {
    cities: cities.map((city) => city.id),
    hour24: raw.hour24 === undefined ? true : Boolean(raw.hour24),
    showSeconds: raw.showSeconds === undefined ? false : Boolean(raw.showSeconds),
    showDate: raw.showDate === undefined ? true : Boolean(raw.showDate),
    theme,
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 目标时区的当前时/分/秒与日期信息 */
export interface CityTime {
  hour: number
  minute: number
  second: number
  /** YYYY-MM-DD */
  dateIso: string
  /** 与本地日历日的差值：-1 昨天 / 0 今天 / 1 明天 */
  dayOffset: number
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getFormatter(tz: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(tz)
  if (cached) return cached
  let formatter: Intl.DateTimeFormat
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    formatter = new Intl.DateTimeFormat('en-CA', {
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }
  formatterCache.set(tz, formatter)
  return formatter
}

export function getCityTime(tz: string, now = new Date()): CityTime {
  const parts = getFormatter(tz).formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '0'

  const year = Number(read('year'))
  const month = Number(read('month'))
  const day = Number(read('day'))
  const hour = Number(read('hour')) % 24
  const minute = Number(read('minute'))
  const second = Number(read('second'))

  const cityDate = new Date(year, month - 1, day)
  const localDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dayOffset = Math.round((cityDate.getTime() - localDate.getTime()) / 86_400_000)

  return {
    hour,
    minute,
    second,
    dateIso: `${year}-${pad2(month)}-${pad2(day)}`,
    dayOffset,
  }
}

export function formatCityTime(time: CityTime, options: { hour24: boolean; showSeconds: boolean }): string {
  const hour24 = time.hour
  let displayHour = hour24
  let suffix = ''
  if (!options.hour24) {
    suffix = hour24 < 12 ? 'AM' : 'PM'
    displayHour = hour24 % 12 || 12
  }
  const base = options.hour24
    ? `${pad2(displayHour)}:${pad2(time.minute)}`
    : `${displayHour}:${pad2(time.minute)}`
  const withSeconds = options.showSeconds ? `${base}:${pad2(time.second)}` : base
  return suffix ? `${withSeconds} ${suffix}` : withSeconds
}

export function dayOffsetLabel(offset: number): string {
  if (offset === 1) return '明天'
  if (offset === -1) return '昨天'
  if (offset === 2) return '后天'
  if (offset === -2) return '前天'
  return ''
}

export function formatCityDate(dateIso: string): string {
  const parts = dateIso.split('-').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 3) return dateIso
  return `${parts[1]}/${parts[2]}`
}
