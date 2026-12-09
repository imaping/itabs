import { SolarDay } from 'tyme4ts'

/**
 * 基于 tyme4ts 将公历日期格式化为标准农历月日（如「十一月初一」「闰六月十五」）
 */
export function formatLunarDate(date: Date): string {
  try {
    const solar = SolarDay.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate())
    const lunar = solar.getLunarDay()
    return `${lunar.getLunarMonth().getName()}${lunar.getName()}`
  } catch {
    return ''
  }
}
