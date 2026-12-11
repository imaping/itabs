export type TodoPriority = 'low' | 'normal' | 'high'
export type TodoSortMode = 'manual' | 'priority' | 'due'
export type TodoThemeId = 'paper' | 'sky' | 'mint' | 'ink'

export interface TodoItem {
  id: string
  text: string
  done: boolean
  listId: string
  priority: TodoPriority
  createdAt: number
  doneAt?: number
  /** 截止日 YYYY-MM-DD（可选） */
  dueDate?: string
}

export interface TodoList {
  id: string
  name: string
  color: string
}

export interface TodoWidgetConfig extends Record<string, unknown> {
  lists: TodoList[]
  items: TodoItem[]
  /** 'all' 表示跨分组汇总 */
  activeListId: string
  showCompleted: boolean
  sortMode: TodoSortMode
  theme: TodoThemeId
}

export const TODO_ALL_LIST_ID = 'all'
export const TODO_MAX_ITEMS = 300
export const TODO_MAX_LISTS = 12

export const TODO_PRIORITY_META: Record<TodoPriority, { label: string; color: string; short: string }> = {
  high: { label: '高优先级', color: '#f43f5e', short: '高' },
  normal: { label: '普通', color: '#f59e0b', short: '中' },
  low: { label: '低优先级', color: '#94a3b8', short: '低' },
}

export const TODO_SORT_LABELS: Record<TodoSortMode, string> = {
  manual: '手动顺序',
  priority: '按优先级',
  due: '按截止日',
}

export const TODO_LIST_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6'] as const

export interface TodoThemeMeta {
  name: string
  /** 卡片外层类（浅色纸卡 / 深色墨卡） */
  shell: string
  /** 分隔线与次级面底色 */
  surface: string
  muted: string
  accent: string
  progressTrack: string
}

export const TODO_THEMES: Record<TodoThemeId, TodoThemeMeta> = {
  paper: {
    name: '素纸',
    shell: 'bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100',
    surface: 'bg-slate-100 dark:bg-white/8',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#6366f1',
    progressTrack: 'rgba(15,23,42,0.10)',
  },
  sky: {
    name: '晴空',
    shell:
      'bg-gradient-to-br from-white via-sky-50 to-indigo-50 text-slate-900 dark:from-[#0b1220] dark:via-[#0f1e33] dark:to-[#16233d] dark:text-slate-100',
    surface: 'bg-sky-500/10 dark:bg-white/8',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#0284c7',
    progressTrack: 'rgba(2,132,199,0.16)',
  },
  mint: {
    name: '薄荷',
    shell:
      'bg-gradient-to-br from-white via-emerald-50 to-teal-50 text-slate-900 dark:from-[#0b1a15] dark:via-[#0d241d] dark:to-[#123029] dark:text-slate-100',
    surface: 'bg-emerald-500/10 dark:bg-white/8',
    muted: 'text-slate-400 dark:text-slate-500',
    accent: '#059669',
    progressTrack: 'rgba(5,150,105,0.16)',
  },
  ink: {
    name: '墨黑',
    shell: 'bg-gradient-to-br from-slate-900 to-slate-800 text-slate-100',
    surface: 'bg-white/10',
    muted: 'text-slate-400',
    accent: '#38bdf8',
    progressTrack: 'rgba(255,255,255,0.16)',
  },
}

function clampText(text: string, max: number): string {
  return text.trim().slice(0, max)
}

function isPriority(raw: unknown): raw is TodoPriority {
  return raw === 'low' || raw === 'normal' || raw === 'high'
}

function isSortMode(raw: unknown): raw is TodoSortMode {
  return raw === 'manual' || raw === 'priority' || raw === 'due'
}

function formatIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function createDefaultTodoLists(): TodoList[] {
  return [
    { id: 'list-work', name: '工作', color: TODO_LIST_COLORS[0] },
    { id: 'list-life', name: '生活', color: TODO_LIST_COLORS[1] },
  ]
}

export function createDefaultTodoItems(now = new Date()): TodoItem[] {
  const base = now.getTime()
  const today = formatIso(now)
  return [
    {
      id: 'todo-seed-1',
      text: '整理本周工作计划',
      done: false,
      listId: 'list-work',
      priority: 'high',
      createdAt: base - 7200_000,
      dueDate: today,
    },
    {
      id: 'todo-seed-2',
      text: '回复未读邮件',
      done: false,
      listId: 'list-work',
      priority: 'normal',
      createdAt: base - 5400_000,
      dueDate: formatIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)),
    },
    {
      id: 'todo-seed-3',
      text: '买牛奶与水果',
      done: false,
      listId: 'list-life',
      priority: 'low',
      createdAt: base - 3600_000,
    },
  ]
}

export function createDefaultTodoConfig(now = new Date()): TodoWidgetConfig {
  return {
    lists: createDefaultTodoLists(),
    items: createDefaultTodoItems(now),
    activeListId: TODO_ALL_LIST_ID,
    showCompleted: true,
    sortMode: 'manual',
    theme: 'paper',
  }
}

export function sanitizeTodoLists(raw: unknown): TodoList[] {
  if (!Array.isArray(raw)) return createDefaultTodoLists()
  const out: TodoList[] = []
  const usedIds = new Set<string>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const name = typeof obj.name === 'string' ? clampText(obj.name, 16) : ''
    if (!name) continue
    let id = typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 32) : ''
    if (!id || usedIds.has(id)) id = `list-${crypto.randomUUID().slice(0, 8)}`
    usedIds.add(id)
    out.push({
      id,
      name,
      color:
        typeof obj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.color)
          ? obj.color
          : TODO_LIST_COLORS[out.length % TODO_LIST_COLORS.length],
    })
    if (out.length >= TODO_MAX_LISTS) break
  }
  return out.length > 0 ? out : createDefaultTodoLists()
}

export function sanitizeTodoItems(raw: unknown, lists: TodoList[]): TodoItem[] {
  if (!Array.isArray(raw)) return []
  const validListIds = new Set(lists.map((l) => l.id))
  const fallbackListId = lists[0]?.id ?? 'list-work'
  const out: TodoItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const text = typeof obj.text === 'string' ? clampText(obj.text, 120) : ''
    if (!text) continue
    out.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 40) : `todo-${crypto.randomUUID().slice(0, 8)}`,
      text,
      done: Boolean(obj.done),
      listId:
        typeof obj.listId === 'string' && validListIds.has(obj.listId) ? obj.listId : fallbackListId,
      priority: isPriority(obj.priority) ? obj.priority : 'normal',
      createdAt: Number.isFinite(obj.createdAt as number) ? Number(obj.createdAt) : Date.now(),
      doneAt: Number.isFinite(obj.doneAt as number) ? Number(obj.doneAt) : undefined,
      dueDate:
        typeof obj.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dueDate)
          ? obj.dueDate
          : undefined,
    })
    if (out.length >= TODO_MAX_ITEMS) break
  }
  return out
}

export function normalizeTodoConfig(raw: Record<string, unknown>): TodoWidgetConfig {
  const lists = sanitizeTodoLists(raw.lists)
  const activeListId =
    typeof raw.activeListId === 'string' &&
    (raw.activeListId === TODO_ALL_LIST_ID || lists.some((l) => l.id === raw.activeListId))
      ? raw.activeListId
      : TODO_ALL_LIST_ID
  const theme: TodoThemeId =
    typeof raw.theme === 'string' && raw.theme in TODO_THEMES ? (raw.theme as TodoThemeId) : 'paper'
  return {
    lists,
    items: sanitizeTodoItems(raw.items, lists),
    activeListId,
    showCompleted: raw.showCompleted === undefined ? true : Boolean(raw.showCompleted),
    sortMode: isSortMode(raw.sortMode) ? raw.sortMode : 'manual',
    theme,
  }
}

const PRIORITY_WEIGHT: Record<TodoPriority, number> = { high: 0, normal: 1, low: 2 }

export function filterTodos(items: TodoItem[], listId: string): TodoItem[] {
  if (listId === TODO_ALL_LIST_ID) return items
  return items.filter((item) => item.listId === listId)
}

export function sortTodos(items: TodoItem[], mode: TodoSortMode): TodoItem[] {
  const copy = [...items]
  if (mode === 'priority') {
    copy.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      const diff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
      if (diff !== 0) return diff
      return a.createdAt - b.createdAt
    })
  } else if (mode === 'due') {
    copy.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      const aDue = a.dueDate ?? '9999-12-31'
      const bDue = b.dueDate ?? '9999-12-31'
      if (aDue !== bDue) return aDue < bDue ? -1 : 1
      return a.createdAt - b.createdAt
    })
  } else {
    copy.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      return a.createdAt - b.createdAt
    })
  }
  return copy
}

export function visibleTodos(config: TodoWidgetConfig): TodoItem[] {
  const scoped = filterTodos(config.items || [], config.activeListId)
  const filtered = config.showCompleted ? scoped : scoped.filter((item) => !item.done)
  return sortTodos(filtered, config.sortMode)
}

export interface TodoProgress {
  done: number
  total: number
  percent: number
  pending: number
}

export function todoProgress(items: TodoItem[]): TodoProgress {
  const total = items.length
  const done = items.filter((item) => item.done).length
  return {
    done,
    total,
    pending: total - done,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  }
}

export interface DueLabel {
  text: string
  tone: 'overdue' | 'today' | 'soon' | 'normal'
}

/** 截止日提醒文案：逾期 / 今天 / 明天 / 具体日期 */
export function formatDueLabel(dueDate?: string, now = new Date()): DueLabel | null {
  if (!dueDate) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const parts = dueDate.split('-').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null
  const target = new Date(parts[0], parts[1] - 1, parts[2])
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000)
  if (diff < 0) return { text: `逾期 ${Math.abs(diff)} 天`, tone: 'overdue' }
  if (diff === 0) return { text: '今天截止', tone: 'today' }
  if (diff === 1) return { text: '明天截止', tone: 'today' }
  if (diff <= 3) return { text: `${diff} 天后`, tone: 'soon' }
  return { text: `${target.getMonth() + 1}/${target.getDate()}`, tone: 'normal' }
}

export function cyclePriority(priority: TodoPriority): TodoPriority {
  if (priority === 'normal') return 'high'
  if (priority === 'high') return 'low'
  return 'normal'
}

export function createTodoItem(text: string, listId: string): TodoItem {
  return {
    id: `todo-${crypto.randomUUID().slice(0, 8)}`,
    text: clampText(text, 120),
    done: false,
    listId,
    priority: 'normal',
    createdAt: Date.now(),
  }
}
