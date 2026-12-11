import { getYearHolidays, type HolidayOccurrence } from '@/utils/holidaySource'

export type HolidayThemeId = 'glass' | 'light' | 'sunset'

export interface HolidayWidgetConfig extends Record<string, unknown> {
  /** 用户覆盖的假期天数（假期 id → 天数） */
  customDays: Record<string, number>
  /** 列表展示的未来假期数量 */
  showCount: number
  theme: HolidayThemeId
  showLeaveTip: boolean
}

export const HOLIDAY_THEMES: Record<
  HolidayThemeId,
  { name: string; shell: string; muted: string; accent: string; preview: string }
> = {
  glass: {
    name: '毛玻璃',
    shell: 'bg-slate-900/45 text-white backdrop-blur-xl',
    muted: 'text-white/65',
    accent: '#fbbf24',
    preview: 'linear-gradient(135deg, rgba(15,23,42,0.6), rgba(71,85,105,0.35))',
  },
  light: {
    name: '素白',
    shell: 'bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#ef4444',
    preview: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
  },
  sunset: {
    name: '暮色',
    shell:
      'bg-gradient-to-br from-[#4c0519] via-[#9f1239] to-[#f59e0b] text-white',
    muted: 'text-white/70',
    accent: '#fde68a',
    preview: 'linear-gradient(135deg, #4c0519, #f59e0b)',
  },
}

export interface HolidayOverview {
  /** 今天正在放的假期 */
  current: HolidayOccurrence | null
  /** 今天在假期中的第几天（1-based） */
  currentDayIndex: number
  /** 下一个假期 */
  next: HolidayOccurrence | null
  /** 距下一个假期开始的自然日数 */
  daysToNext: number
  /** 未来假期列表（含下一个） */
  upcoming: HolidayOccurrence[]
}

function parseIso(iso: string): Date {
  const parts = iso.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(parts[0], (parts[1] ?? 1) - 1, parts[2] ?? 1)
}

function diffDays(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate())
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function getHolidayOverview(
  config: HolidayWidgetConfig,
  now = new Date(),
): HolidayOverview {
  const year = now.getFullYear()
  const customDays = config.customDays || {}
  const today = new Date(year, now.getMonth(), now.getDate())

  // 跨年假期会同时出现在相邻两年的结果里，按 id 去重
  const deduped = new Map<string, HolidayOccurrence>()
  for (const item of [...getYearHolidays(year, customDays), ...getYearHolidays(year + 1, customDays)]) {
    if (!deduped.has(item.id)) deduped.set(item.id, item)
  }
  const candidates = [...deduped.values()].sort((a, b) => a.startIso.localeCompare(b.startIso))

  let current: HolidayOccurrence | null = null
  let currentDayIndex = 0
  for (const item of candidates) {
    const start = parseIso(item.startIso)
    const end = parseIso(item.endIso)
    if (today.getTime() >= start.getTime() && today.getTime() <= end.getTime()) {
      current = item
      currentDayIndex = diffDays(start, today) + 1
      break
    }
  }

  const upcomingAll = candidates.filter((item) => parseIso(item.endIso).getTime() >= today.getTime())
  const next = upcomingAll.find((item) => !current || item.id !== current.id) ?? upcomingAll[0] ?? null
  const daysToNext = next ? Math.max(0, diffDays(today, parseIso(next.startIso))) : 0

  return {
    current,
    currentDayIndex,
    next,
    daysToNext,
    upcoming: upcomingAll.slice(0, Math.max(1, Math.min(6, config.showCount || 3))),
  }
}

export function normalizeHolidayConfig(raw: Record<string, unknown>): HolidayWidgetConfig {
  const rawCustom = raw.customDays && typeof raw.customDays === 'object'
    ? (raw.customDays as Record<string, unknown>)
    : {}
  const customDays: Record<string, number> = {}
  for (const [key, value] of Object.entries(rawCustom)) {
    const num = Number(value)
    if (Number.isFinite(num) && num >= 1 && num <= 15) customDays[key] = Math.round(num)
  }
  const theme: HolidayThemeId =
    typeof raw.theme === 'string' && raw.theme in HOLIDAY_THEMES
      ? (raw.theme as HolidayThemeId)
      : 'glass'
  const showCount = Number(raw.showCount)
  return {
    customDays,
    showCount: Number.isFinite(showCount) ? Math.min(6, Math.max(1, Math.round(showCount))) : 3,
    theme,
    showLeaveTip: raw.showLeaveTip === undefined ? true : Boolean(raw.showLeaveTip),
  }
}

export function createDefaultHolidayConfig(): HolidayWidgetConfig {
  return { customDays: {}, showCount: 3, theme: 'glass', showLeaveTip: true }
}

// 数据层统一收敛到 src/utils/holidaySource.ts，这里只做转发，避免调用方大范围改动
export {
  ensureYearHolidaysLoaded,
  formatHolidayRange,
  hasRemoteHolidayYear,
  HOLIDAY_RULES_FOR_UI,
  holidaySourceLabel,
} from '@/utils/holidaySource'
export { getYearHolidays }
export type { HolidayDataSource, HolidayOccurrence, LeaveSuggestion } from '@/utils/holidaySource'
