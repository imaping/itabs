import type { GridItem, LinkItem } from './schema'

export type BuiltinShortcutKey = 'add' | 'store' | 'settings' | 'wallpaper'

export interface BuiltinShortcutMeta {
  key: BuiltinShortcutKey
  url: `itab://${BuiltinShortcutKey}`
  title: string
  description: string
  category: string
  shortText: string
  bgColor: string
  allowInFolder: boolean
}

export const BUILTIN_ADD_ICON_URL = 'itab://add' as const

export const BUILTIN_SHORTCUTS: readonly BuiltinShortcutMeta[] = [
  {
    key: 'add',
    url: 'itab://add',
    title: '添加图标',
    description: '添加到桌面后，可以通过此图标快速打开添加图标功能',
    category: '热门',
    shortText: '+',
    bgColor: '#ffffff',
    allowInFolder: false,
  },
  {
    key: 'store',
    url: 'itab://store',
    title: '组件商店',
    description: '添加到桌面后，快速打开小组件商店',
    category: '热门',
    shortText: '组件',
    bgColor: '#2563eb',
    allowInFolder: true,
  },
  {
    key: 'settings',
    url: 'itab://settings',
    title: '设置',
    description: '快速打开外观、布局与备份设置面板',
    category: '热门',
    shortText: '设置',
    bgColor: '#ffffff',
    allowInFolder: true,
  },
  {
    key: 'wallpaper',
    url: 'itab://wallpaper',
    title: '壁纸库',
    description: '快速切换每日必应、精选渐变或本地壁纸',
    category: '热门',
    shortText: '壁纸',
    bgColor: '#0ea5e9',
    allowInFolder: true,
  },
] as const

const SHORTCUT_MAP = new Map<string, BuiltinShortcutMeta>(
  BUILTIN_SHORTCUTS.map((item) => [item.url, item]),
)

export function normalizeBuiltinUrl(rawUrl?: string): string {
  if (!rawUrl) return ''
  return rawUrl.trim().toLowerCase().replace(/\/+$/, '')
}

export function getBuiltinShortcut(rawUrl?: string): BuiltinShortcutMeta | undefined {
  const normalized = normalizeBuiltinUrl(rawUrl)
  if (!normalized.startsWith('itab://')) return undefined
  return SHORTCUT_MAP.get(normalized)
}

export function isBuiltinShortcutUrl(rawUrl?: string): boolean {
  return Boolean(getBuiltinShortcut(rawUrl))
}

export function isAddIconUrl(rawUrl?: string): boolean {
  return normalizeBuiltinUrl(rawUrl) === BUILTIN_ADD_ICON_URL
}

export function isAddIconItem(item?: GridItem | null): item is LinkItem {
  return Boolean(item && item.type === 'link' && isAddIconUrl(item.url))
}
