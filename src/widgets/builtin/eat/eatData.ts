export type MealSlot = 'all' | 'breakfast' | 'lunch' | 'dinner' | 'night'
export type EatThemeId = 'sunny' | 'light' | 'dark'

export interface EatEntry {
  id: string
  name: string
  emoji: string
  /** 适合的餐别标签 */
  tags: MealSlot[]
}

export interface EatHistoryItem {
  id: string
  name: string
  emoji: string
  at: number
}

export interface EatWidgetConfig extends Record<string, unknown> {
  pool: EatEntry[]
  /** 当前筛选的餐别 */
  meal: MealSlot
  /** 最近一次抽中的食物 id */
  lastPickId: string
  /** 抽取历史（最新在前，最多 20 条） */
  history: EatHistoryItem[]
  /** 避免连续抽到同一项 */
  avoidRepeat: boolean
  theme: EatThemeId
}

export const EAT_MAX_HISTORY = 20
export const EAT_MAX_POOL = 120

export const MEAL_LABELS: Record<MealSlot, string> = {
  all: '随便吃',
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  night: '夜宵',
}

export const EMOTICON_CHOICES = [
  '🍜', '🍚', '🍛', '🍝', '🍕', '🍔', '🍟', '🌮', '🍣', '🍤',
  '🥟', '🥘', '🍲', '🍳', '🥗', '🍱', '🍢', '🧋', '🥤', '☕',
  '🍞', '🥐', '🍰', '🍦', '🍉', '🍎', '🥩', '🍗', '🐟', '🥬',
]

export const EAT_THEMES: Record<
  EatThemeId,
  { name: string; shell: string; muted: string; accent: string; preview: string }
> = {
  sunny: {
    name: '食欲黄',
    shell: 'bg-gradient-to-br from-[#ffd93d] via-[#ffc233] to-[#ffb020] text-[#4a3506]',
    muted: 'text-[#4a3506]/65',
    accent: '#b45309',
    preview: 'linear-gradient(135deg, #ffd93d, #ffb020)',
  },
  light: {
    name: '素白',
    shell: 'bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#f59e0b',
    preview: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
  },
  dark: {
    name: '深夜',
    shell: 'bg-gradient-to-br from-slate-900 to-slate-800 text-slate-100',
    muted: 'text-slate-400',
    accent: '#fbbf24',
    preview: 'linear-gradient(135deg, #0f172a, #1e293b)',
  },
}

const ALL_MEALS: MealSlot[] = ['all', 'breakfast', 'lunch', 'dinner', 'night']

function isMealSlot(value: unknown): value is MealSlot {
  return typeof value === 'string' && (ALL_MEALS as string[]).includes(value)
}

export function createDefaultEatPool(): EatEntry[] {
  const seed: Array<[string, string, MealSlot[]]> = [
    ['小笼包 + 豆浆', '🥟', ['breakfast']],
    ['煎饼果子', '🥞', ['breakfast']],
    ['皮蛋瘦肉粥', '🍚', ['breakfast']],
    ['豆浆油条', '🥐', ['breakfast']],
    ['牛肉面', '🍜', ['lunch', 'dinner']],
    ['番茄炒蛋盖饭', '🍅', ['lunch', 'dinner']],
    ['黄焖鸡米饭', '🍗', ['lunch', 'dinner']],
    ['螺蛳粉', '🍜', ['lunch', 'dinner', 'night']],
    ['麻辣香锅', '🥘', ['lunch', 'dinner']],
    ['兰州拉面', '🍲', ['lunch', 'dinner']],
    ['煲仔饭', '🍚', ['lunch', 'dinner']],
    ['日式咖喱饭', '🍛', ['lunch', 'dinner']],
    ['寿司拼盘', '🍣', ['lunch', 'dinner']],
    ['重庆小面', '🍜', ['lunch', 'night']],
    ['水煮鱼', '🐟', ['dinner']],
    ['火锅', '🍲', ['dinner', 'night']],
    ['烤肉', '🥩', ['dinner', 'night']],
    ['轻食沙拉', '🥗', ['lunch', 'dinner']],
    ['沙县拌面', '🍜', ['lunch', 'night']],
    ['披萨', '🍕', ['lunch', 'dinner', 'night']],
    ['汉堡薯条', '🍔', ['lunch', 'dinner', 'night']],
    ['烧烤', '🍢', ['night']],
    ['小龙虾', '🦐', ['night']],
    ['关东煮', '🍢', ['night']],
    ['螺蛳粉（重辣）', '🌶', ['night']],
  ]
  return seed.map(([name, emoji, tags], idx) => ({
    id: `eat-${idx + 1}`,
    name,
    emoji,
    tags: tags.length > 0 ? tags : ['all'],
  }))
}

export function createDefaultEatConfig(): EatWidgetConfig {
  return {
    pool: createDefaultEatPool(),
    meal: 'all',
    lastPickId: '',
    history: [],
    avoidRepeat: true,
    theme: 'sunny',
  }
}

export function sanitizeEatPool(raw: unknown): EatEntry[] {
  if (!Array.isArray(raw)) return createDefaultEatPool()
  const out: EatEntry[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 40) : ''
    if (!name) continue
    const tags = Array.isArray(obj.tags)
      ? obj.tags.filter((tag): tag is MealSlot => isMealSlot(tag))
      : []
    out.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 40) : `eat-${crypto.randomUUID().slice(0, 8)}`,
      name,
      emoji: typeof obj.emoji === 'string' && obj.emoji ? obj.emoji.slice(0, 4) : '🍽',
      tags: tags.length > 0 ? tags : ['all'],
    })
    if (out.length >= EAT_MAX_POOL) break
  }
  return out.length > 0 ? out : createDefaultEatPool()
}

function sanitizeHistory(raw: unknown): EatHistoryItem[] {
  if (!Array.isArray(raw)) return []
  const out: EatHistoryItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const name = typeof obj.name === 'string' ? obj.name.slice(0, 40) : ''
    if (!name) continue
    out.push({
      id: typeof obj.id === 'string' ? obj.id.slice(0, 40) : `eat-hist-${out.length}`,
      name,
      emoji: typeof obj.emoji === 'string' && obj.emoji ? obj.emoji.slice(0, 4) : '🍽',
      at: Number.isFinite(obj.at as number) ? Number(obj.at) : Date.now(),
    })
    if (out.length >= EAT_MAX_HISTORY) break
  }
  return out
}

export function normalizeEatConfig(raw: Record<string, unknown>): EatWidgetConfig {
  const theme: EatThemeId =
    typeof raw.theme === 'string' && raw.theme in EAT_THEMES ? (raw.theme as EatThemeId) : 'sunny'
  const pool = sanitizeEatPool(raw.pool)
  const meal = isMealSlot(raw.meal) ? raw.meal : 'all'
  const lastPickId =
    typeof raw.lastPickId === 'string' && pool.some((item) => item.id === raw.lastPickId)
      ? raw.lastPickId
      : ''
  return {
    pool,
    meal,
    lastPickId,
    history: sanitizeHistory(raw.history),
    avoidRepeat: raw.avoidRepeat === undefined ? true : Boolean(raw.avoidRepeat),
    theme,
  }
}

export function entriesForMeal(pool: EatEntry[], meal: MealSlot): EatEntry[] {
  if (meal === 'all') return pool
  const filtered = pool.filter(
    (entry) => entry.tags.includes(meal) || entry.tags.includes('all'),
  )
  return filtered.length > 0 ? filtered : pool
}

export interface EatPickResult {
  entry: EatEntry | null
  nextHistory: EatHistoryItem[]
}

/** 随机抽取一项，可选避免连续重复，并写入历史 */
export function pickEat(config: EatWidgetConfig, options?: { meal?: MealSlot }): EatPickResult {
  const meal = options?.meal ?? config.meal
  const candidates = entriesForMeal(config.pool, meal)
  if (candidates.length === 0) return { entry: null, nextHistory: config.history }

  let pool = candidates
  if (config.avoidRepeat && candidates.length > 1 && config.lastPickId) {
    const withoutLast = candidates.filter((entry) => entry.id !== config.lastPickId)
    if (withoutLast.length > 0) pool = withoutLast
  }

  const entry = pool[Math.floor(Math.random() * pool.length)] ?? candidates[0] ?? null
  if (!entry) return { entry: null, nextHistory: config.history }

  const historyItem: EatHistoryItem = {
    id: entry.id,
    name: entry.name,
    emoji: entry.emoji,
    at: Date.now(),
  }
  const nextHistory = [historyItem, ...config.history.filter((item) => item.id !== entry.id)].slice(
    0,
    EAT_MAX_HISTORY,
  )
  return { entry, nextHistory }
}

export function resolveCurrentEntry(config: EatWidgetConfig): EatEntry | null {
  if (config.lastPickId) {
    const matched = config.pool.find((entry) => entry.id === config.lastPickId)
    if (matched) return matched
  }
  const candidates = entriesForMeal(config.pool, config.meal)
  return candidates[0] ?? null
}

export function formatHistoryTime(at: number, now = Date.now()): string {
  const diff = now - at
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return `${Math.floor(diff / 86_400_000)} 天前`
}
