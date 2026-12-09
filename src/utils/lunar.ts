const LUNAR_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月']
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

export function formatLunarDate(date: Date): string {
  try {
    const formatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'numeric',
      day: 'numeric',
    })
    const parts = formatter.formatToParts(date)
    const monthPart = parts.find((p) => p.type === 'month')?.value || ''
    const dayPart = parts.find((p) => p.type === 'day')?.value || ''

    const dayNum = Number.parseInt(dayPart, 10)
    const dayText = Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 30 ? LUNAR_DAYS[dayNum - 1] : dayPart

    const isLeap = monthPart.includes('闰')
    const monthNum = Number.parseInt(monthPart.replace(/\D/g, ''), 10)
    const monthText =
      Number.isFinite(monthNum) && monthNum >= 1 && monthNum <= 12
        ? `${isLeap ? '闰' : ''}${LUNAR_MONTHS[monthNum - 1]}`
        : monthPart

    return `${monthText}${dayText}`
  } catch {
    return ''
  }
}
