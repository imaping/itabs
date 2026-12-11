import { LegalHoliday, LunarDay, SolarTerm } from 'tyme4ts'

export type HolidayThemeId = 'glass' | 'light' | 'sunset'

export interface HolidayWidgetConfig extends Record<string, unknown> {
  /** 用户覆盖的假期天数（假期 id → 天数） */
  customDays: Record<string, number>
  /** 列表展示的未来假期数量 */
  showCount: number
  theme: HolidayThemeId
  showLeaveTip: boolean
}

export interface LeaveSuggestion {
  /** 请假天数 */
  needLeave: number
  /** 连休天数 */
  span: number
  /** 拼接方向 */
  direction: 'before' | 'after' | 'none'
  text: string
}

export interface HolidayOccurrence {
  id: string
  name: string
  /** 假期首日 YYYY-MM-DD */
  startIso: string
  /** 假期末日 YYYY-MM-DD */
  endIso: string
  /** 假期天数（含首末日） */
  days: number
  color: string
  /** 数据来源：官方调休表 / 农历规则推算 */
  source: 'legal' | 'rules'
  leave: LeaveSuggestion | null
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

interface HolidayRule {
  id: string
  name: string
  days: number
  color: string
  kind: 'solar' | 'lunar' | 'term'
  month?: number
  day?: number
  term?: string
}

/** 官方假期缺表时的农历规则兜底（清明为节气，其余为农历固定月日） */
const HOLIDAY_RULES: readonly HolidayRule[] = [
  { id: 'new-year', name: '元旦', days: 3, color: '#ef4444', kind: 'solar', month: 1, day: 1 },
  { id: 'spring', name: '春节', days: 8, color: '#f97316', kind: 'lunar', month: 1, day: 1 },
  { id: 'qingming', name: '清明节', days: 3, color: '#10b981', kind: 'term', term: '清明' },
  { id: 'labor', name: '劳动节', days: 5, color: '#3b82f6', kind: 'solar', month: 5, day: 1 },
  { id: 'dragon', name: '端午节', days: 3, color: '#06b6d4', kind: 'lunar', month: 5, day: 5 },
  { id: 'mid-autumn', name: '中秋节', days: 3, color: '#a855f7', kind: 'lunar', month: 8, day: 15 },
  { id: 'national', name: '国庆节', days: 7, color: '#f43f5e', kind: 'solar', month: 10, day: 1 },
] as const

const HOLIDAY_COLOR_BY_NAME: Array<{ match: RegExp; color: string; id: string }> = [
  { match: /元旦/, color: '#ef4444', id: 'new-year' },
  { match: /春节/, color: '#f97316', id: 'spring' },
  { match: /清明/, color: '#10b981', id: 'qingming' },
  { match: /劳动/, color: '#3b82f6', id: 'labor' },
  { match: /端午/, color: '#06b6d4', id: 'dragon' },
  { match: /中秋/, color: '#a855f7', id: 'mid-autumn' },
  { match: /国庆/, color: '#f43f5e', id: 'national' },
  { match: /抗战/, color: '#64748b', id: 'v-day' },
]

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function parseIso(iso: string): Date {
  const parts = iso.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(parts[0], (parts[1] ?? 1) - 1, parts[2] ?? 1)
}

function addDays(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta)
}

function diffDays(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate())
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

function colorForName(name: string): { color: string; id: string } {
  const matched = HOLIDAY_COLOR_BY_NAME.find((entry) => entry.match.test(name))
  return matched ? { color: matched.color, id: matched.id } : { color: '#64748b', id: `holiday-${name}` }
}

function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

/**
 * 请假攻略：按自然周末推算「请 N 天可连休 M 天」
 * 只做前后各 0~2 天的最小拼接，不臆造官方调休
 */
function buildLeaveSuggestion(start: Date, end: Date): LeaveSuggestion | null {
  let extendedStart = start
  let extendedEnd = end
  while (isWeekend(addDays(extendedStart, -1))) extendedStart = addDays(extendedStart, -1)
  while (isWeekend(addDays(extendedEnd, 1))) extendedEnd = addDays(extendedEnd, 1)

  const baseSpan = diffDays(extendedStart, extendedEnd) + 1
  const beforeWorkday = !isWeekend(addDays(start, -1))
  const afterWorkday = !isWeekend(addDays(end, 1))

  if (!beforeWorkday && !afterWorkday) {
    if (baseSpan > diffDays(start, end) + 1) {
      return { needLeave: 0, span: baseSpan, direction: 'none', text: `无需请假即可连休 ${baseSpan} 天` }
    }
    return null
  }

  // 向前 / 向后各尝试请 1~2 天，取连休天数更大的方案
  let best: LeaveSuggestion | null = null
  for (const dir of ['before', 'after'] as const) {
    const edge = dir === 'before' ? start : end
    if (dir === 'before' && !beforeWorkday) continue
    if (dir === 'after' && !afterWorkday) continue
    for (const need of [1, 2]) {
      const leaveStart = dir === 'before' ? addDays(edge, -need) : extendedStart
      const leaveEnd = dir === 'after' ? addDays(edge, need) : extendedEnd
      const span = diffDays(leaveStart, leaveEnd) + 1
      const text =
        dir === 'before'
          ? `提前请 ${need} 天，可连休 ${span} 天`
          : `延后请 ${need} 天，可连休 ${span} 天`
      if (!best || span > best.span) {
        best = { needLeave: need, span, direction: dir, text }
      }
    }
  }
  return best
}

interface RawHolidaySpan {
  name: string
  start: Date
  end: Date
  source: 'legal' | 'rules'
}

/** 官方调休表：逐日扫描 LegalHoliday，把连续非工作日合并成一个假期区间 */
function scanLegalSpans(year: number): RawHolidaySpan[] {
  const spans: RawHolidaySpan[] = []
  let cursor = new Date(year, 0, 1)
  let runStart: Date | null = null
  let runEnd: Date | null = null
  let runName = ''

  const flush = () => {
    if (runStart && runEnd) {
      spans.push({ name: runName || '法定假期', start: runStart, end: runEnd, source: 'legal' })
    }
    runStart = null
    runEnd = null
    runName = ''
  }

  while (cursor.getFullYear() === year) {
    let legal: LegalHoliday | null = null
    try {
      legal = LegalHoliday.fromYmd(cursor.getFullYear(), cursor.getMonth() + 1, cursor.getDate())
    } catch {
      legal = null
    }
    const isHoliday = Boolean(legal && !legal.isWork())
    if (isHoliday) {
      const name = legal?.getName() ?? ''
      const continues = runEnd !== null && diffDays(runEnd, cursor) === 1
      if (continues) {
        runEnd = cursor
        if (name && runName && name !== runName && !runName.includes(name)) {
          runName = `${runName}·${name}`
        } else if (!runName && name) {
          runName = name
        }
      } else {
        flush()
        runStart = cursor
        runEnd = cursor
        runName = name
      }
    } else {
      flush()
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1)
  }
  flush()
  return spans
}

/** 官方表缺失时的农历 / 节气推算 */
function buildRuleSpans(year: number, customDays: Record<string, number>): RawHolidaySpan[] {
  const spans: RawHolidaySpan[] = []
  for (const rule of HOLIDAY_RULES) {
    let startDate: Date | null = null
    try {
      if (rule.kind === 'solar' && rule.month && rule.day) {
        startDate = new Date(year, rule.month - 1, rule.day)
      } else if (rule.kind === 'lunar' && rule.month && rule.day) {
        const solar = LunarDay.fromYmd(year, rule.month, rule.day).getSolarDay()
        startDate = new Date(solar.getYear(), solar.getMonth() - 1, solar.getDay())
      } else if (rule.kind === 'term' && rule.term) {
        const solar = SolarTerm.fromName(year, rule.term).getSolarDay()
        startDate = new Date(solar.getYear(), solar.getMonth() - 1, solar.getDay())
      }
    } catch {
      startDate = null
    }
    if (!startDate) continue

    const days = Math.max(1, Math.min(15, Number(customDays[rule.id]) || rule.days))
    spans.push({
      name: rule.name,
      start: startDate,
      end: addDays(startDate, days - 1),
      source: 'rules',
    })
  }
  return spans
}

/** 合并相邻或重叠的假期区间（例如国庆与中秋连休） */
function mergeSpans(spans: RawHolidaySpan[]): HolidayOccurrence[] {
  if (spans.length === 0) return []
  const sorted = [...spans].sort((a, b) => a.start.getTime() - b.start.getTime())
  const merged: RawHolidaySpan[] = []

  for (const span of sorted) {
    const last = merged[merged.length - 1]
    if (last && diffDays(last.end, span.start) <= 1) {
      if (span.end.getTime() > last.end.getTime()) last.end = span.end
      if (!last.name.includes(span.name)) last.name = `${last.name}·${span.name}`
      if (span.source === 'legal') last.source = 'legal'
    } else {
      merged.push({ ...span })
    }
  }

  return merged.map((span) => {
    const days = diffDays(span.start, span.end) + 1
    const colorInfo = colorForName(span.name)
    return {
      id: `${colorInfo.id}-${formatIso(span.start)}`,
      name: span.name,
      startIso: formatIso(span.start),
      endIso: formatIso(span.end),
      days,
      color: colorInfo.color,
      source: span.source,
      leave: buildLeaveSuggestion(span.start, span.end),
    }
  })
}

const yearCache = new Map<string, HolidayOccurrence[]>()

/** 供设置面板展示的规则清单（天数可被用户覆盖） */
export const HOLIDAY_RULES_FOR_UI = HOLIDAY_RULES.map((rule) => ({
  id: rule.id,
  name: rule.name,
  color: rule.color,
  days: rule.days,
}))

/** 某公历年份的全部假期（官方表优先，缺失则按农历规则推算，按年份 + 自定义天数缓存） */
export function getYearHolidays(year: number, customDays: Record<string, number>): HolidayOccurrence[] {
  const cacheKey = `${year}:${JSON.stringify(customDays)}`
  const cached = yearCache.get(cacheKey)
  if (cached) return cached

  let spans = scanLegalSpans(year)
  if (spans.length === 0) spans = buildRuleSpans(year, customDays)
  const occurrences = mergeSpans(spans)

  yearCache.set(cacheKey, occurrences)
  return occurrences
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

export function getHolidayOverview(
  config: HolidayWidgetConfig,
  now = new Date(),
): HolidayOverview {
  const year = now.getFullYear()
  const customDays = config.customDays || {}
  const today = new Date(year, now.getMonth(), now.getDate())

  const candidates = [
    ...getYearHolidays(year, customDays),
    ...getYearHolidays(year + 1, customDays),
  ].sort((a, b) => a.startIso.localeCompare(b.startIso))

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

export function formatHolidayRange(occurrence: HolidayOccurrence): string {
  const start = parseIso(occurrence.startIso)
  const end = parseIso(occurrence.endIso)
  const startLabel = `${start.getMonth() + 1}月${start.getDate()}日`
  const endLabel = `${end.getMonth() + 1}月${end.getDate()}日`
  return startLabel === endLabel ? startLabel : `${startLabel} - ${endLabel}`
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
