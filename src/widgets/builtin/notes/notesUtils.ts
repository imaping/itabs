export type NoteColorId = 'yellow' | 'pink' | 'blue' | 'green' | 'purple' | 'gray'

export interface NoteItem {
  id: string
  title: string
  content: string
  color: NoteColorId
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export interface NotesWidgetConfig extends Record<string, unknown> {
  notes: NoteItem[]
  /** 弹窗中当前选中的便签 */
  activeId: string
  /** 卡片展示顺序：置顶优先 / 最近编辑优先 */
  cardOrder: 'pinned' | 'latest'
  /** 卡片是否展示正文摘要 */
  showExcerpt: boolean
}

export const NOTES_MAX_COUNT = 80
export const NOTES_CONTENT_MAX = 4000

export interface NoteColorMeta {
  name: string
  /** 便签底色与文字色（同时覆盖深浅色主题） */
  shell: string
  /** 便签顶部色条 / 强调色 */
  accent: string
  /** 列表小圆点色 */
  dot: string
}

export const NOTE_COLORS: Record<NoteColorId, NoteColorMeta> = {
  yellow: {
    name: '暖黄',
    shell:
      'bg-[#fff8db] text-[#4a3a12] dark:bg-[#3a3218] dark:text-[#f5e7bd]',
    accent: '#f2c94c',
    dot: '#f2c94c',
  },
  pink: {
    name: '樱粉',
    shell:
      'bg-[#ffe6ec] text-[#5c2436] dark:bg-[#3b2129] dark:text-[#fbd7e2]',
    accent: '#f472b6',
    dot: '#f472b6',
  },
  blue: {
    name: '天蓝',
    shell:
      'bg-[#e4f2ff] text-[#153651] dark:bg-[#152a3d] dark:text-[#d3e8fb]',
    accent: '#60a5fa',
    dot: '#60a5fa',
  },
  green: {
    name: '薄荷',
    shell:
      'bg-[#e5f8ec] text-[#153b26] dark:bg-[#153025] dark:text-[#cdeed7]',
    accent: '#34d399',
    dot: '#34d399',
  },
  purple: {
    name: '藕荷',
    shell:
      'bg-[#efe7ff] text-[#33235c] dark:bg-[#261f3d] dark:text-[#ded3fb]',
    accent: '#a78bfa',
    dot: '#a78bfa',
  },
  gray: {
    name: '素灰',
    shell:
      'bg-[#f3f4f6] text-[#252a33] dark:bg-[#26282d] dark:text-[#e3e6ea]',
    accent: '#94a3b8',
    dot: '#94a3b8',
  },
}

const COLOR_KEYS = Object.keys(NOTE_COLORS) as NoteColorId[]

function clampText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.slice(0, max) : ''
}

function isColorId(value: unknown): value is NoteColorId {
  return typeof value === 'string' && (COLOR_KEYS as string[]).includes(value)
}

export function noteExcerpt(content: string, max = 60): string {
  const flat = content.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

export function noteLineCount(content: string): number {
  if (!content.trim()) return 0
  return content.trim().split('\n').length
}

export function createNote(now = Date.now()): NoteItem {
  return {
    id: `note-${crypto.randomUUID().slice(0, 8)}`,
    title: '',
    content: '',
    color: COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)] ?? 'yellow',
    pinned: false,
    createdAt: now,
    updatedAt: now,
  }
}

export function createDefaultNotes(now = Date.now()): NoteItem[] {
  return [
    {
      id: 'note-seed-1',
      title: 'iTabs 操作小技巧',
      content:
        '· 拖拽图标到另一个图标中心即可合并为文件夹\n· Ctrl + K 打开全局快搜\n· Alt + 1~9 快速切换分组\n· 右键桌面空白处可以添加组件与更换壁纸',
      color: 'yellow',
      pinned: true,
      createdAt: now - 86_400_000,
      updatedAt: now - 3_600_000,
    },
    {
      id: 'note-seed-2',
      title: '本周复盘',
      content: '1. 把新标签页整理成自己的桌面\n2. 给常用站点建一个分组\n3. 每天花 5 分钟清空待办',
      color: 'blue',
      pinned: false,
      createdAt: now - 172_800_000,
      updatedAt: now - 7_200_000,
    },
  ]
}

export function createDefaultNotesConfig(now = Date.now()): NotesWidgetConfig {
  const notes = createDefaultNotes(now)
  return {
    notes,
    activeId: notes[0]?.id ?? '',
    cardOrder: 'pinned',
    showExcerpt: true,
  }
}

export function sanitizeNotes(raw: unknown): NoteItem[] {
  if (!Array.isArray(raw)) return createDefaultNotes()
  const out: NoteItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const title = clampText(obj.title, 60).trim()
    const content = clampText(obj.content, NOTES_CONTENT_MAX)
    if (!title && !content.trim()) continue
    out.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 40) : `note-${crypto.randomUUID().slice(0, 8)}`,
      title,
      content,
      color: isColorId(obj.color) ? obj.color : 'yellow',
      pinned: Boolean(obj.pinned),
      createdAt: Number.isFinite(obj.createdAt as number) ? Number(obj.createdAt) : Date.now(),
      updatedAt: Number.isFinite(obj.updatedAt as number) ? Number(obj.updatedAt) : Date.now(),
    })
    if (out.length >= NOTES_MAX_COUNT) break
  }
  // 允许空列表（用户主动删光便签后不恢复示例数据）
  return out
}

export function normalizeNotesConfig(raw: Record<string, unknown>): NotesWidgetConfig {
  const notes = sanitizeNotes(raw.notes)
  const activeId =
    typeof raw.activeId === 'string' && notes.some((n) => n.id === raw.activeId)
      ? raw.activeId
      : (notes[0]?.id ?? '')
  return {
    notes,
    activeId,
    cardOrder: raw.cardOrder === 'latest' ? 'latest' : 'pinned',
    showExcerpt: raw.showExcerpt === undefined ? true : Boolean(raw.showExcerpt),
  }
}

export function sortNotes(notes: NoteItem[], order: NotesWidgetConfig['cardOrder']): NoteItem[] {
  const copy = [...notes]
  if (order === 'latest') {
    copy.sort((a, b) => b.updatedAt - a.updatedAt)
    return copy
  }
  copy.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updatedAt - a.updatedAt
  })
  return copy
}

/** 便签首行标题：无标题时取正文首行 */
export function noteDisplayTitle(note: NoteItem): string {
  if (note.title.trim()) return note.title.trim()
  const firstLine = note.content.split('\n').find((line) => line.trim())
  return firstLine ? firstLine.trim().slice(0, 28) : '空便签'
}

export function formatNoteTime(timestamp: number, now = Date.now()): string {
  const diff = now - timestamp
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  const d = new Date(timestamp)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
