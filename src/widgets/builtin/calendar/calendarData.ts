import { reactive } from 'vue'
import { SolarDay } from 'tyme4ts'
import type { HolidayDayInfo } from '@shared/schema'
import { api } from '@/utils/api'

export interface CalendarWidgetConfig extends Record<string, unknown> {
  weekStartsOn: 0 | 1 // 0 = 周日, 1 = 周一
}

const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const WEEKDAY_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const

// 按年缓存后端拉取的法定节假日休/班数据（主要用于 tyme4ts 尚未内置的未来年份或临时调整）
const remoteHolidayCache = reactive<Record<number, Record<string, HolidayDayInfo>>>({})
const loadingYears = new Set<number>()

export async function ensureYearHolidaysLoaded(year: number): Promise<void> {
  if (year < 2001 || year > 2099) return
  if (remoteHolidayCache[year] || loadingYears.has(year)) return

  loadingYears.add(year)
  try {
    const res = await api.getYearHolidays(year)
    remoteHolidayCache[year] = res.days || {}
  } catch {
    // 离线或接口失败时静默回退 tyme4ts 内置法定节假日数据
  } finally {
    loadingYears.delete(year)
  }
}

function toSolarDay(date: Date): SolarDay {
  return SolarDay.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function getWeekdayShort(date: Date): string {
  return WEEKDAY_SHORT[date.getDay()]
}

export function getWeekdayFull(date: Date): string {
  return WEEKDAY_FULL[date.getDay()]
}

export function getDayOfYear(date: Date): number {
  return toSolarDay(date).getIndexInYear() + 1
}

export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

export function getConstellation(date: Date): string {
  return `${toSolarDay(date).getConstellation().getName()}座`
}

function resolveHolidayForDate(
  date: Date,
  solar: SolarDay,
): { type: 'rest' | 'work'; name: string } | null {
  const iso = formatIsoDate(date)
  const remoteYearMap = remoteHolidayCache[date.getFullYear()]
  const remoteHit = remoteYearMap?.[iso]
  if (remoteHit) {
    return {
      type: remoteHit.isRest ? 'rest' : 'work',
      name: remoteHit.name,
    }
  }

  const legal = solar.getLegalHoliday()
  if (legal) {
    return {
      type: legal.isWork() ? 'work' : 'rest',
      name: legal.getName(),
    }
  }
  return null
}

export interface HolidayJumpItem {
  label: string
  date: string
}

/**
 * 动态提取指定年份的全部法定节假日首日（用于顶部「假期安排」快速跳转）
 */
export function getHolidayJumpsForYear(year: number): HolidayJumpItem[] {
  const result: HolidayJumpItem[] = []
  const seen = new Set<string>()
  const remoteMap = remoteHolidayCache[year]

  if (remoteMap && Object.keys(remoteMap).length > 0) {
    for (const iso of Object.keys(remoteMap).sort()) {
      const item = remoteMap[iso]
      if (!item.isRest || !item.name || seen.has(item.name)) continue
      seen.add(item.name)
      result.push({ label: `${year} ${item.name}`, date: iso })
    }
    return result
  }

  // 回退使用 tyme4ts 内置法定节假日（覆盖 2001~2027）
  for (let m = 1; m <= 12; m++) {
    const daysInMonth = new Date(year, m, 0).getDate()
    for (let d = 1; d <= daysInMonth; d++) {
      const legal = SolarDay.fromYmd(year, m, d).getLegalHoliday()
      if (!legal || legal.isWork()) continue
      const name = legal.getName()
      if (seen.has(name)) continue
      seen.add(name)
      const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      result.push({ label: `${year} ${name}`, date: iso })
    }
  }
  return result
}

export interface AlmanacDetail {
  yearGanZhi: string
  monthGanZhi: string
  dayGanZhi: string
  zodiac: string
  dayNaYin: string
  jianChu: string
  zhiShen: string
  isYellowRoad: boolean
  clashText: string
  shaDirection: string
  xiShen: string
  fuShen: string
  caiShen: string
  yangGuiShen: string
  yinGuiShen: string
  pengZu: string
  moonPhase: string
  pentadText: string
  good: string[]
  avoid: string[]
}

/**
 * 基于 tyme4ts 离线计算完整老黄历数据（干支、建除、黄黑道、宜忌、冲煞、五神方位、月相、物候、彭祖百忌）
 */
export function getAlmanacDetail(date: Date): AlmanacDetail {
  const solar = toSolarDay(date)
  const sixty = solar.getSixtyCycleDay()
  const yearSc = sixty.getYear()
  const monthSc = sixty.getMonth()
  const daySc = sixty.getSixtyCycle()

  const dayStem = daySc.getHeavenStem()
  const dayBranch = daySc.getEarthBranch()
  const oppositeBranch = dayBranch.getOpposite()
  const twelveStar = sixty.getTwelveStar()

  const recommends = sixty.getRecommends().map((t) => t.getName())
  const avoids = sixty.getAvoids().map((t) => t.getName())

  const phenologyDay = solar.getPhenologyDay()
  const termName = solar.getTerm().getName()
  const phaseName = solar.getPhaseDay().getPhase().getName()

  return {
    yearGanZhi: yearSc.getName(),
    monthGanZhi: monthSc.getName(),
    dayGanZhi: daySc.getName(),
    zodiac: yearSc.getEarthBranch().getZodiac().getName(),
    dayNaYin: daySc.getSound().getName(),
    jianChu: sixty.getDuty().getName(),
    zhiShen: twelveStar.getName(),
    isYellowRoad: twelveStar.getEcliptic().getName() === '黄道',
    clashText: `${dayBranch.getZodiac().getName()}日冲${oppositeBranch.getZodiac().getName()}`,
    shaDirection: dayBranch.getOminous().getName(),
    xiShen: dayStem.getJoyDirection().getName(),
    fuShen: dayStem.getMascotDirection().getName(),
    caiShen: dayStem.getWealthDirection().getName(),
    yangGuiShen: dayStem.getYangDirection().getName(),
    yinGuiShen: dayStem.getYinDirection().getName(),
    pengZu: daySc.getPengZu().getName(),
    moonPhase: phaseName,
    pentadText: `${termName} · ${phenologyDay.getPhenology().getName()}`,
    good: recommends.length > 0 ? recommends : ['诸事不宜'],
    avoid: avoids.length > 0 ? avoids : ['诸事不宜'],
  }
}

export interface CalendarCell {
  date: Date
  iso: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
  isWeekend: boolean
  holidayType?: 'rest' | 'work'
  holidayName?: string
  lunarFull: string
  lunarShort: string
  festival: string
  solarTerm: string
  subLabel: string
  highlightSub: boolean
}

export function buildDayCell(date: Date, currentMonth: number, today: Date): CalendarCell {
  const iso = formatIsoDate(date)
  const solar = toSolarDay(date)
  const lunar = solar.getLunarDay()

  const lunarMonthName = lunar.getLunarMonth().getName()
  const lunarDayName = lunar.getName()
  const lunarFull = `${lunarMonthName}${lunarDayName}`
  const lunarShort = lunarDayName === '初一' ? lunarMonthName : lunarDayName

  const lunarFest = lunar.getFestival()?.getName() || ''
  const solarFest = solar.getFestival()?.getName() || ''
  const termDay = solar.getTermDay()
  const solarTerm = termDay.getDayIndex() === 0 ? termDay.getSolarTerm().getName() : ''

  const festival = lunarFest || solarFest
  const subLabel = festival || solarTerm || lunarShort
  const highlightSub = Boolean(festival || solarTerm)
  const dow = date.getDay()
  const holiday = resolveHolidayForDate(date, solar)

  return {
    date,
    iso,
    day: date.getDate(),
    inCurrentMonth: date.getMonth() === currentMonth,
    isToday: isSameDay(date, today),
    isWeekend: dow === 0 || dow === 6,
    holidayType: holiday?.type,
    holidayName: holiday?.name,
    lunarFull,
    lunarShort,
    festival,
    solarTerm,
    subLabel,
    highlightSub,
  }
}

export function buildMonthGrid(year: number, month: number, weekStartsOn: 0 | 1, today = new Date()): CalendarCell[] {
  const firstDay = new Date(year, month, 1)
  const firstDow = firstDay.getDay()
  const leadingOffset = weekStartsOn === 1 ? (firstDow + 6) % 7 : firstDow

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - leadingOffset + i)
    cells.push(buildDayCell(d, month, today))
  }
  return cells
}
