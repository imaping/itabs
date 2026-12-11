/**
 * 统一假期数据源（日历组件与假期组件共用）
 *
 * 三级优先级：
 *   1. 远程 holiday-cn 逐年 JSON（官方调休，可随上游发布自动更新）
 *   2. tyme4ts 内置 LegalHoliday 调休表（离线兜底，覆盖 2001 ~ 2027）
 *   3. 农历 / 节气规则推算（完全未知年份的近似兜底，天数可被用户覆盖）
 *
 * 远程年表未加载 / 上游未发布该年份时静默降级，并通过内存负缓存 + worker / 扩展端
 * 的短期负缓存避免重复请求。
 */
import { reactive } from 'vue'
import { LegalHoliday, LunarDay, SolarTerm } from 'tyme4ts'
import type { HolidayDayInfo } from '@shared/schema'
import { api } from '@/utils/api'

export type HolidayDataSource = 'remote' | 'legal' | 'rules'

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
  /** 数据来源：远程年表 / 内置官方调休表 / 农历规则推算 */
  source: HolidayDataSource
  leave: LeaveSuggestion | null
}

/** 单日的休 / 班标记（日历格子用） */
export interface HolidayDayMark {
  type: 'rest' | 'work'
  name: string
  source: HolidayDataSource
}

export interface HolidayJumpItem {
  label: string
  date: string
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

/** 官方数据缺表时的农历规则兜底（清明为节气，其余为农历固定月日） */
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

/** holiday-cn 最早年份为 2007，早于此年份仅能依赖 tyme4ts 内置表 */
const REMOTE_MIN_YEAR = 2007
const REMOTE_MAX_YEAR = 2099
/** 远程请求失败后的重试间隔（避免离线时反复等待超时） */
const REMOTE_RETRY_MS = 10 * 60_000
/** 空结果（上游未发布）的重新探测间隔：长时间不刷新页面的场景可自动补上新年表 */
const REMOTE_EMPTY_RETRY_MS = 6 * 60 * 60_000
/** 年表扫描窗口：向前后各延伸若干天，使跨年假期（如元旦）合并为一段 */
const SCAN_WINDOW_BEFORE = 12
const SCAN_WINDOW_AFTER = 10
/** 远程年表（reactive：加载完成后日历 / 假期卡片自动重算） */
const remoteYears = reactive<Record<number, Record<string, HolidayDayInfo>>>({})
const remoteVersion = reactive({ value: 0 })
const loadingYears = new Set<number>()
const retryAt = new Map<number, number>()
const probedAt = new Map<number, number>()
const yearMemo = new Map<string, HolidayOccurrence[]>()

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function isoOf(date: Date): string {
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

function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

function colorForName(name: string): { color: string; id: string } {
  const matched = HOLIDAY_COLOR_BY_NAME.find((entry) => entry.match.test(name))
  return matched ? { color: matched.color, id: matched.id } : { color: '#64748b', id: `holiday-${name}` }
}

/** 数据来源的可信度排序，合并区间时取更强的一侧 */
function strongerSource(a: HolidayDataSource, b: HolidayDataSource): HolidayDataSource {
  const rank: Record<HolidayDataSource, number> = { remote: 3, legal: 2, rules: 1 }
  return rank[a] >= rank[b] ? a : b
}

function appendName(base: string, name: string): string {
  if (!name) return base
  if (!base) return name
  return base.includes(name) ? base : `${base}·${name}`
}

/* ------------------------------------------------------------------ *
 * 远程年表：holiday-cn
 * ------------------------------------------------------------------ */

export function isRemoteHolidayYear(year: number): boolean {
  return Number.isFinite(year) && year >= REMOTE_MIN_YEAR && year <= REMOTE_MAX_YEAR
}

/** 该年是否已拿到非空的远程官方年表 */
export function hasRemoteHolidayYear(year: number): boolean {
  const map = remoteYears[year]
  return Boolean(map && Object.keys(map).length > 0)
}

/**
 * 按年拉取官方调休年表（幂等：同一年份在探测期内只请求一次）。
 * 上游未发布该年份时写入空表负缓存，超过 REMOTE_EMPTY_RETRY_MS 自动重探；
 * 网络失败按 REMOTE_RETRY_MS 退避重试。
 */
export async function ensureYearHolidaysLoaded(year: number): Promise<void> {
  if (!isRemoteHolidayYear(year)) return
  const cached = remoteYears[year]
  if (cached && Object.keys(cached).length > 0) return
  if (cached) {
    // 已探测过但为空（上游尚未发布）：超过重探间隔后再试
    const at = probedAt.get(year) ?? 0
    if (Date.now() - at < REMOTE_EMPTY_RETRY_MS) return
  }
  if (loadingYears.has(year)) return
  const wait = retryAt.get(year)
  if (wait && wait > Date.now()) return

  loadingYears.add(year)
  try {
    const days = (await api.getYearHolidays(year))?.days || {}
    remoteYears[year] = days
    probedAt.set(year, Date.now())
    retryAt.delete(year)
    if (Object.keys(days).length > 0) {
      remoteVersion.value += 1
      yearMemo.clear()
    }
  } catch {
    retryAt.set(year, Date.now() + REMOTE_RETRY_MS)
  } finally {
    loadingYears.delete(year)
  }
}

/* ------------------------------------------------------------------ *
 * 逐日解析
 * ------------------------------------------------------------------ */

function legalMark(date: Date): HolidayDayMark | null {
  let legal: LegalHoliday | null = null
  try {
    legal = LegalHoliday.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate())
  } catch {
    return null
  }
  if (!legal) return null
  return {
    type: legal.isWork() ? 'work' : 'rest',
    name: legal.getName() || '',
    source: 'legal',
  }
}

/**
 * 解析某一天的休 / 班标记：远程年表优先，缺失时回退 tyme4ts 内置表。
 * 返回 null 表示该日既非假期也非调休补班日。
 */
export function resolveHolidayDay(date: Date): HolidayDayMark | null {
  const hit = remoteYears[date.getFullYear()]?.[isoOf(date)]
  if (hit) {
    return {
      type: hit.isRest ? 'rest' : 'work',
      name: hit.name || '',
      source: 'remote',
    }
  }
  return legalMark(date)
}

/* ------------------------------------------------------------------ *
 * 区间构建
 * ------------------------------------------------------------------ */

interface RawSpan {
  name: string
  start: Date
  end: Date
  source: HolidayDataSource
}

/** 扫描某年（含跨年前后窗口）的连续休息日，合并成一个假期区间 */
function buildSpansForYear(year: number): RawSpan[] {
  const from = addDays(new Date(year, 0, 1), -SCAN_WINDOW_BEFORE)
  const until = addDays(new Date(year + 1, 0, 1), SCAN_WINDOW_AFTER)
  const untilTime = until.getTime()
  const spans: RawSpan[] = []
  let current: RawSpan | null = null

  for (let cursor = from; cursor.getTime() <= untilTime; cursor = addDays(cursor, 1)) {
    const mark = resolveHolidayDay(cursor)
    if (mark && mark.type === 'rest') {
      if (current && diffDays(current.end, cursor) === 1) {
        current.end = cursor
        current.name = appendName(current.name, mark.name)
        current.source = strongerSource(current.source, mark.source)
      } else {
        if (current) spans.push(current)
        current = { name: mark.name, start: cursor, end: cursor, source: mark.source }
      }
    } else if (current) {
      spans.push(current)
      current = null
    }
  }
  if (current) spans.push(current)

  // 只保留与该年有交集的区间（跨年假期在两年的列表里都会出现，由调用方按 id 去重）
  return spans.filter((span) => span.end.getFullYear() >= year && span.start.getFullYear() <= year)
}

/** 官方表缺失时的农历 / 节气推算 */
function buildRuleSpans(year: number, customDays: Record<string, number>): RawSpan[] {
  const spans: RawSpan[] = []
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

function toOccurrence(span: RawSpan): HolidayOccurrence {
  const colorInfo = colorForName(span.name)
  const name = span.name || '法定假期'
  return {
    id: `${colorInfo.id}-${isoOf(span.start)}`,
    name,
    startIso: isoOf(span.start),
    endIso: isoOf(span.end),
    days: diffDays(span.start, span.end) + 1,
    color: colorInfo.color,
    source: span.source,
    leave: buildLeaveSuggestion(span.start, span.end),
  }
}

/**
 * 某公历年份的全部假期（远程年表 → 内置官方表 → 农历规则，按年份 + 远程版本 + 自定义天数缓存）
 */
export function getYearHolidays(
  year: number,
  customDays: Record<string, number> = {},
): HolidayOccurrence[] {
  // 读取版本号：远程年表加载后让依赖它的 computed 重新求值
  const version = remoteVersion.value
  const cacheKey = `${year}:${version}:${JSON.stringify(customDays)}`
  const cached = yearMemo.get(cacheKey)
  if (cached) return cached

  let spans = buildSpansForYear(year)
  if (spans.length === 0) spans = buildRuleSpans(year, customDays)
  const occurrences = spans.map(toOccurrence)

  yearMemo.set(cacheKey, occurrences)
  return occurrences
}

/** 顶部「假期安排」快速跳转项：优先远程官方表，缺失时回退内置表 */
export function getHolidayJumpsForYear(year: number): HolidayJumpItem[] {
  const result: HolidayJumpItem[] = []
  const seen = new Set<string>()
  const remoteMap = remoteYears[year]

  if (remoteMap && Object.keys(remoteMap).length > 0) {
    for (const iso of Object.keys(remoteMap).sort()) {
      const item = remoteMap[iso]
      if (!item.isRest || !item.name || seen.has(item.name)) continue
      seen.add(item.name)
      result.push({ label: `${year} ${item.name}`, date: iso })
    }
    return result
  }

  // 回退使用 tyme4ts 内置法定节假日（覆盖 2001 ~ 2027）
  for (let m = 1; m <= 12; m++) {
    const daysInMonth = new Date(year, m, 0).getDate()
    for (let d = 1; d <= daysInMonth; d++) {
      const mark = legalMark(new Date(year, m - 1, d))
      if (!mark || mark.type === 'work') continue
      const name = mark.name || '法定假期'
      if (seen.has(name)) continue
      seen.add(name)
      result.push({ label: `${year} ${name}`, date: `${year}-${pad2(m)}-${pad2(d)}` })
    }
  }
  return result
}

/** 供设置面板展示的规则清单（天数可被用户覆盖） */
export const HOLIDAY_RULES_FOR_UI = HOLIDAY_RULES.map((rule) => ({
  id: rule.id,
  name: rule.name,
  color: rule.color,
  days: rule.days,
}))

export function formatHolidayRange(occurrence: HolidayOccurrence): string {
  const start = parseIso(occurrence.startIso)
  const end = parseIso(occurrence.endIso)
  const startLabel = `${start.getMonth() + 1}月${start.getDate()}日`
  const endLabel = `${end.getMonth() + 1}月${end.getDate()}日`
  return startLabel === endLabel ? startLabel : `${startLabel} - ${endLabel}`
}

export function holidaySourceLabel(source: HolidayDataSource): string {
  if (source === 'remote') return '官方调休数据（在线同步）'
  if (source === 'legal') return '官方调休数据（内置表）'
  return '按农历规则推算'
}
