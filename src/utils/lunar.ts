const LUNAR_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '腊月']
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

const MONTH_ALIAS_TO_NUM: Record<string, number> = {
  正月: 1, 一月: 1,
  二月: 2,
  三月: 3,
  四月: 4,
  五月: 5,
  六月: 6,
  七月: 7,
  八月: 8,
  九月: 9,
  十月: 10,
  冬月: 11, 十一月: 11,
  腊月: 12, 十二月: 12,
}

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
    const cleanMonth = monthPart.replace(/闰/g, '').trim()
    const parsedNum = Number.parseInt(cleanMonth.replace(/\D/g, ''), 10)
    const monthNum = Number.isFinite(parsedNum) ? parsedNum : MONTH_ALIAS_TO_NUM[cleanMonth]
    const monthText =
      monthNum !== undefined && monthNum >= 1 && monthNum <= 12
        ? `${isLeap ? '闰' : ''}${LUNAR_MONTHS[monthNum - 1]}`
        : monthPart.replace(/冬月/g, '十一月')

    return `${monthText}${dayText}`
  } catch {
    return ''
  }
}
