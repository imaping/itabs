export type CountdownCategory = 'anniversary' | 'holiday' | 'life' | 'work' | 'goal' | 'other'
export type CountdownRepeat = 'none' | 'yearly' | 'monthly' | 'weekly'
export type CountdownThemeId = 'lunar-night' | 'aurora' | 'sunset' | 'ocean' | 'rose'
export type CountdownUnit = 'day' | 'week' | 'month' | 'year'

export interface CountdownEvent {
  id: string
  title: string
  /** ISO 日期字符串 YYYY-MM-DD */
  targetDate: string
  category: CountdownCategory
  repeat: CountdownRepeat
  pinned: boolean
  note?: string
}

export interface CountdownWidgetConfig extends Record<string, unknown> {
  theme: CountdownThemeId
  events: CountdownEvent[]
  /** 单事件独立组件模式标记 */
  standalone?: boolean
}

export const COUNTDOWN_CATEGORY_META: Record<CountdownCategory, { label: string; color: string }> = {
  anniversary: { label: '纪念日', color: '#f43f5e' },
  holiday: { label: '节日', color: '#f59e0b' },
  life: { label: '生活', color: '#10b981' },
  work: { label: '工作', color: '#3b82f6' },
  goal: { label: '目标', color: '#8b5cf6' },
  other: { label: '其他', color: '#64748b' },
}

export const COUNTDOWN_REPEAT_LABELS: Record<CountdownRepeat, string> = {
  none: '不重复',
  yearly: '每年重复',
  monthly: '每月重复',
  weekly: '每周重复',
}

export const COUNTDOWN_THEMES: Record<
  CountdownThemeId,
  { name: string; background: string; accent: string; hasMoon?: boolean }
> = {
  'lunar-night': {
    name: '星夜月球',
    background: 'radial-gradient(circle at 82% 20%, rgba(148,163,184,0.28) 0%, rgba(30,41,59,0.5) 26%, #0b1120 75%)',
    accent: '#e2e8f0',
    hasMoon: true,
  },
  aurora: {
    name: '极光靛蓝',
    background: 'linear-gradient(145deg, #0f172a 0%, #312e81 52%, #0e7490 100%)',
    accent: '#67e8f9',
  },
  sunset: {
    name: '暮色琥珀',
    background: 'linear-gradient(145deg, #431407 0%, #9a3412 52%, #f59e0b 100%)',
    accent: '#fde68a',
  },
  ocean: {
    name: '深海蔚蓝',
    background: 'linear-gradient(145deg, #082f49 0%, #0369a1 52%, #38bdf8 100%)',
    accent: '#bae6fd',
  },
  rose: {
    name: '绯红浪漫',
    background: 'linear-gradient(145deg, #4c0519 0%, #9f1239 52%, #fb7185 100%)',
    accent: '#fecdd3',
  },
}

function toLocalDate(iso: string): Date {
  const parts = iso.split('-').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function formatDateIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function clampDayInMonth(year: number, month: number, day: number): Date {
  const lastDay = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, lastDay))
}

export interface ComputedCountdown {
  event: CountdownEvent
  /** 有效目标日（循环事件会自动计算下一次发生日期） */
  effectiveDate: Date
  effectiveIso: string
  /** 距离今天的天数：>0 未来，0 今天，<0 已过去 */
  diffDays: number
  absDays: number
  status: 'upcoming' | 'today' | 'past'
  statusLabel: string
}

export function computeCountdown(event: CountdownEvent, now = new Date()): ComputedCountdown {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const base = toLocalDate(event.targetDate)
  let effective = base

  if (event.repeat === 'yearly') {
    let candidate = clampDayInMonth(today.getFullYear(), base.getMonth(), base.getDate())
    if (candidate.getTime() < today.getTime()) {
      candidate = clampDayInMonth(today.getFullYear() + 1, base.getMonth(), base.getDate())
    }
    effective = candidate
  } else if (event.repeat === 'monthly') {
    let candidate = clampDayInMonth(today.getFullYear(), today.getMonth(), base.getDate())
    if (candidate.getTime() < today.getTime()) {
      candidate = clampDayInMonth(today.getFullYear(), today.getMonth() + 1, base.getDate())
    }
    effective = candidate
  } else if (event.repeat === 'weekly') {
    const targetDow = base.getDay()
    const delta = (targetDow - today.getDay() + 7) % 7
    effective = new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta)
  }

  const diffDays = Math.round((effective.getTime() - today.getTime()) / 86_400_000)
  const absDays = Math.abs(diffDays)
  const status: ComputedCountdown['status'] = diffDays > 0 ? 'upcoming' : diffDays === 0 ? 'today' : 'past'
  const statusLabel = status === 'today' ? '就是今天' : status === 'upcoming' ? '还有' : '已过'

  return {
    event,
    effectiveDate: effective,
    effectiveIso: formatDateIso(effective),
    diffDays,
    absDays,
    status,
    statusLabel,
  }
}

export function sortCountdowns(events: CountdownEvent[], now = new Date()): ComputedCountdown[] {
  return events
    .map((ev) => computeCountdown(ev, now))
    .sort((a, b) => {
      if (a.event.pinned !== b.event.pinned) return a.event.pinned ? -1 : 1
      // 即将到来优先于已过去
      const aFuture = a.diffDays >= 0
      const bFuture = b.diffDays >= 0
      if (aFuture !== bFuture) return aFuture ? -1 : 1
      return a.absDays - b.absDays
    })
}

export function formatCountdownByUnit(absDays: number, unit: CountdownUnit): { value: string; unitLabel: string } {
  if (unit === 'week') {
    return { value: (absDays / 7).toFixed(1).replace(/\.0$/, ''), unitLabel: '周' }
  }
  if (unit === 'month') {
    return { value: (absDays / 30.4375).toFixed(1).replace(/\.0$/, ''), unitLabel: '月' }
  }
  if (unit === 'year') {
    return { value: (absDays / 365.2425).toFixed(2).replace(/\.?0+$/, ''), unitLabel: '年' }
  }
  return { value: String(absDays), unitLabel: '天' }
}

export function createDefaultCountdownEvents(now = new Date()): CountdownEvent[] {
  const nextYear = now.getFullYear() + 1
  // 找到下一个周五作为示例
  const daysToFriday = (5 - now.getDay() + 7) % 7 || 7
  const friday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToFriday)
  // 下月发薪日（15号）
  const payday = new Date(now.getFullYear(), now.getMonth(), 15)

  return [
    {
      id: 'cd-new-year',
      title: `${nextYear} 新年元旦`,
      targetDate: `${nextYear}-01-01`,
      category: 'holiday',
      repeat: 'yearly',
      pinned: true,
      note: '新的一年，保持热爱，奔赴山海',
    },
    {
      id: 'cd-weekend',
      title: '距离周五',
      targetDate: formatDateIso(friday),
      category: 'work',
      repeat: 'weekly',
      pinned: false,
      note: '每周期待的快乐周五',
    },
    {
      id: 'cd-payday',
      title: '发薪日',
      targetDate: formatDateIso(payday),
      category: 'life',
      repeat: 'monthly',
      pinned: false,
      note: '每月 15 日发薪提醒',
    },
  ]
}
