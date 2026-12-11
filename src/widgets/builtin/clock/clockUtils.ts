import { CLOCK_FONTS } from '@shared/presets'
import { formatLunarDate } from '@/utils/lunar'

export type ClockThemeId = 'glass' | 'dark' | 'light' | 'accent'

export interface ClockWidgetConfig extends Record<string, unknown> {
  hour24: boolean
  showSeconds: boolean
  showDate: boolean
  showWeekday: boolean
  showLunar: boolean
  /** 取自 CLOCK_FONTS 的字体 id */
  fontFamily: string
  bold: boolean
  theme: ClockThemeId
  /** 字号相对系数（0.7 ~ 1.3） */
  scale: number
}

export const CLOCK_THEMES: Record<
  ClockThemeId,
  { name: string; shell: string; muted: string; accent: string; preview: string }
> = {
  glass: {
    name: '毛玻璃',
    shell: 'bg-slate-900/40 text-white backdrop-blur-xl',
    muted: 'text-white/65',
    accent: '#ffffff',
    preview: 'linear-gradient(135deg, rgba(15,23,42,0.55), rgba(51,65,85,0.35))',
  },
  dark: {
    name: '墨黑',
    shell: 'bg-gradient-to-br from-slate-950 to-slate-800 text-slate-100',
    muted: 'text-slate-400',
    accent: '#38bdf8',
    preview: 'linear-gradient(135deg, #020617, #1e293b)',
  },
  light: {
    name: '素白',
    shell: 'bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#6366f1',
    preview: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
  },
  accent: {
    name: '主题色',
    shell: 'text-white',
    muted: 'text-white/70',
    accent: '#ffffff',
    preview: 'var(--accent-color)',
  },
}

const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export const CLOCK_SCALE_MIN = 0.7
export const CLOCK_SCALE_MAX = 1.3

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export interface ClockText {
  time: string
  meridiem: string
}

export function formatClockTime(date: Date, options: { hour24: boolean; showSeconds: boolean }): ClockText {
  const hour24 = date.getHours()
  const minutes = pad2(date.getMinutes())
  const seconds = pad2(date.getSeconds())

  if (options.hour24) {
    const hour = pad2(hour24)
    return {
      time: options.showSeconds ? `${hour}:${minutes}:${seconds}` : `${hour}:${minutes}`,
      meridiem: '',
    }
  }

  const meridiem = hour24 < 12 ? 'AM' : 'PM'
  const hour = hour24 % 12 || 12
  return {
    time: options.showSeconds ? `${hour}:${minutes}:${seconds}` : `${hour}:${minutes}`,
    meridiem,
  }
}

export function formatClockDate(
  date: Date,
  options: { showDate: boolean; showWeekday: boolean; showLunar: boolean },
): string {
  const parts: string[] = []
  if (options.showDate) {
    parts.push(`${date.getMonth() + 1}月${date.getDate()}日`)
  }
  if (options.showWeekday) {
    parts.push(WEEKDAY_LABELS[date.getDay()] ?? '')
  }
  if (options.showLunar) {
    const lunar = formatLunarDate(date)
    if (lunar) parts.push(lunar)
  }
  return parts.filter(Boolean).join('  ')
}

export function resolveClockFont(fontId: string): string {
  const matched = CLOCK_FONTS.find((font) => font.id === fontId)
  const fallback = CLOCK_FONTS[1] ?? CLOCK_FONTS[0]
  return (matched ?? fallback).css
}

export function clampClockScale(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 1
  return Math.min(CLOCK_SCALE_MAX, Math.max(CLOCK_SCALE_MIN, Math.round(num * 100) / 100))
}

export function normalizeClockConfig(raw: Record<string, unknown>): ClockWidgetConfig {
  const theme: ClockThemeId =
    typeof raw.theme === 'string' && raw.theme in CLOCK_THEMES ? (raw.theme as ClockThemeId) : 'glass'
  const fontFamily =
    typeof raw.fontFamily === 'string' && CLOCK_FONTS.some((font) => font.id === raw.fontFamily)
      ? raw.fontFamily
      : 'harmony'
  return {
    hour24: raw.hour24 === undefined ? true : Boolean(raw.hour24),
    showSeconds: raw.showSeconds === undefined ? false : Boolean(raw.showSeconds),
    showDate: raw.showDate === undefined ? true : Boolean(raw.showDate),
    showWeekday: raw.showWeekday === undefined ? true : Boolean(raw.showWeekday),
    showLunar: raw.showLunar === undefined ? true : Boolean(raw.showLunar),
    fontFamily,
    bold: Boolean(raw.bold),
    theme,
    scale: clampClockScale(raw.scale),
  }
}

export function createDefaultClockConfig(): ClockWidgetConfig {
  return {
    hour24: true,
    showSeconds: false,
    showDate: true,
    showWeekday: true,
    showLunar: true,
    fontFamily: 'harmony',
    bold: false,
    theme: 'glass',
    scale: 1,
  }
}
