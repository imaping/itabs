import { formatLunarDate } from '@/utils/lunar'

export interface CalendarWidgetConfig extends Record<string, unknown> {
  weekStartsOn: 0 | 1 // 0 = 周日, 1 = 周一
}

const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const WEEKDAY_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const

const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const
const ZODIACS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'] as const

const SOLAR_FESTIVALS: Record<string, string> = {
  '01-01': '元旦',
  '02-14': '情人节',
  '03-08': '妇女节',
  '03-12': '植树节',
  '04-01': '愚人节',
  '05-01': '劳动节',
  '05-04': '青年节',
  '06-01': '儿童节',
  '07-01': '建党节',
  '08-01': '建军节',
  '09-10': '教师节',
  '10-01': '国庆节',
  '10-31': '万圣夜',
  '12-25': '圣诞节',
}

const LUNAR_FESTIVALS: Record<string, string> = {
  正月初一: '春节',
  正月十五: '元宵',
  二月初二: '龙抬头',
  五月初五: '端午',
  七月初七: '七夕',
  七月十五: '中元',
  八月十五: '中秋',
  九月初九: '重阳',
  腊月初八: '腊八',
  腊月廿三: '小年',
}

// 24 节气（21 世纪近似通式，覆盖 2000-2099 年）
const SOLAR_TERM_NAMES = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
  '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
  '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
] as const

const SOLAR_TERM_C_21 = [
  5.4055, 20.12, 3.87, 18.73, 5.63, 20.646,
  4.81, 20.1, 5.52, 21.04, 5.678, 21.37,
  7.108, 22.83, 7.5, 23.13, 7.646, 23.042,
  8.318, 23.438, 7.438, 22.36, 7.18, 21.94,
] as const

const GOOD_THINGS = [
  '出行', '会友', '整理', '学习', '签约', '读书', '运动', '复盘',
  '规划', '写作', '纳新', '沐浴', '理发', '栽种', '祈福', '采购',
] as const

const AVOID_THINGS = [
  '熬夜', '冲动消费', '拖延', '争执', '久坐', '暴饮暴食', '轻信谣言', '仓促决策',
  '过度劳累', '情绪化', '忽视休息', '半途而废',
] as const

export function getSolarTerm(date: Date): string {
  const year = date.getFullYear()
  if (year < 2000 || year > 2099) return ''
  const month = date.getMonth() // 0..11
  const day = date.getDate()
  const y = year % 100
  const leapAdjust = Math.floor((y - 1) / 4)
  const idx1 = month * 2
  const idx2 = month * 2 + 1

  const day1 = Math.floor(y * 0.2422 + SOLAR_TERM_C_21[idx1]) - (month < 2 ? leapAdjust : Math.floor(y / 4))
  const day2 = Math.floor(y * 0.2422 + SOLAR_TERM_C_21[idx2]) - (month < 2 ? leapAdjust : Math.floor(y / 4))

  if (day === day1) return SOLAR_TERM_NAMES[idx1]
  if (day === day2) return SOLAR_TERM_NAMES[idx2]
  return ''
}

export function getWeekdayShort(date: Date): string {
  return WEEKDAY_SHORT[date.getDay()]
}

export function getWeekdayFull(date: Date): string {
  return WEEKDAY_FULL[date.getDay()]
}

export function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0)
  const diff = date.getTime() - start.getTime()
  return Math.floor(diff / 86_400_000)
}

export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

export function getGanZhiYear(date: Date): { ganZhi: string; zodiac: string } {
  // 以公历年近似，春节前约略按阴历正月校正
  const lunar = formatLunarDate(date)
  let year = date.getFullYear()
  if (date.getMonth() === 0 && (lunar.startsWith('腊月') || lunar.startsWith('十一月') || lunar.startsWith('冬月'))) {
    year -= 1
  }
  const stemIdx = ((year - 4) % 10 + 10) % 10
  const branchIdx = ((year - 4) % 12 + 12) % 12
  return {
    ganZhi: `${HEAVENLY_STEMS[stemIdx]}${EARTHLY_BRANCHES[branchIdx]}年`,
    zodiac: ZODIACS[branchIdx],
  }
}

export function getConstellation(date: Date): string {
  const m = date.getMonth() + 1
  const d = date.getDate()
  const signs = ['摩羯座', '水瓶座', '双鱼座', '白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', '天秤座', '天蝎座', '射手座', '摩羯座']
  const edgeDays = [20, 19, 21, 20, 21, 22, 23, 23, 23, 24, 23, 22]
  return d < edgeDays[m - 1] ? signs[m - 1] : signs[m]
}

export function getAlmanacTips(date: Date): { good: string[]; avoid: string[] } {
  const seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
  const good: string[] = []
  const avoid: string[] = []
  for (let i = 0; i < 4; i++) {
    const item = GOOD_THINGS[(seed + i * 5) % GOOD_THINGS.length]
    if (!good.includes(item)) good.push(item)
  }
  for (let i = 0; i < 3; i++) {
    const item = AVOID_THINGS[(seed * 3 + i * 4) % AVOID_THINGS.length]
    if (!avoid.includes(item)) avoid.push(item)
  }
  return { good, avoid }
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

export interface CalendarCell {
  date: Date
  iso: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
  isWeekend: boolean
  lunarFull: string
  lunarShort: string
  festival: string
  solarTerm: string
  subLabel: string
  highlightSub: boolean
}

export function buildDayCell(date: Date, currentMonth: number, today: Date): CalendarCell {
  const lunarFull = formatLunarDate(date)
  const mmdd = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const solarFest = SOLAR_FESTIVALS[mmdd] || ''
  const lunarFest = LUNAR_FESTIVALS[lunarFull] || ''
  const solarTerm = getSolarTerm(date)

  // 初一展示月名，其余展示日名
  let lunarShort = lunarFull
  if (lunarFull.endsWith('初一')) {
    lunarShort = lunarFull.slice(0, -2)
  } else if (lunarFull.length >= 2) {
    lunarShort = lunarFull.slice(-2)
  }

  const festival = lunarFest || solarFest
  const subLabel = festival || solarTerm || lunarShort
  const highlightSub = Boolean(festival || solarTerm)
  const dow = date.getDay()

  return {
    date,
    iso: formatIsoDate(date),
    day: date.getDate(),
    inCurrentMonth: date.getMonth() === currentMonth,
    isToday: isSameDay(date, today),
    isWeekend: dow === 0 || dow === 6,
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
