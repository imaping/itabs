import { SolarDay } from 'tyme4ts'
import { resolveHolidayDay } from '@/utils/holidaySource'

export interface CalendarWidgetConfig extends Record<string, unknown> {
  weekStartsOn: 0 | 1 // 0 = 周日, 1 = 周一
}

const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const WEEKDAY_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const

// 假期数据统一由 @/utils/holidaySource 提供（远程 holiday-cn → tyme4ts 内置表 → 农历规则）
export { ensureYearHolidaysLoaded, getHolidayJumpsForYear } from '@/utils/holidaySource'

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

function resolveHolidayForDate(date: Date): { type: 'rest' | 'work'; name: string } | null {
  const mark = resolveHolidayDay(date)
  return mark ? { type: mark.type, name: mark.name } : null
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
  const holiday = resolveHolidayForDate(date)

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
