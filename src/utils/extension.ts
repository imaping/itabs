import { findBrandByUrl } from '@shared/brands'
import { buildIconProxyUrl } from '@shared/icon'
import type { LinkItem } from '@shared/schema'
import type { ParsedBookmarkGroup } from './bookmarks'

export interface ExtensionTab {
  id?: number
  title?: string
  url?: string
  favIconUrl?: string
  active?: boolean
}

export interface ExtensionBookmarkNode {
  id: string
  title: string
  url?: string
  children?: ExtensionBookmarkNode[]
}

export interface PendingExtensionLink {
  url: string
  title: string
  favIconUrl?: string
  createdAt: number
}

export interface ExtensionStorageArea {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>
  set: (items: Record<string, unknown>) => Promise<void>
  remove: (keys: string | string[]) => Promise<void>
}

export interface ExtensionMessageSender {
  id?: string
  url?: string
}

export interface ExtensionRuntime {
  id?: string
  getURL: (path: string) => string
  sendMessage?: (message: unknown) => Promise<unknown>
  onMessage?: {
    addListener: (
      listener: (
        message: unknown,
        sender: ExtensionMessageSender,
        sendResponse: (response?: unknown) => void,
      ) => void | boolean,
    ) => void
    removeListener: (
      listener: (
        message: unknown,
        sender: ExtensionMessageSender,
        sendResponse: (response?: unknown) => void,
      ) => void | boolean,
    ) => void
  }
}

export interface ExtensionApi {
  runtime?: ExtensionRuntime
  i18n?: {
    getMessage: (name: string) => string
  }
  tabs?: {
    query: (queryInfo: { active?: boolean; currentWindow?: boolean }) => Promise<ExtensionTab[]>
    create: (createProperties: { url?: string; active?: boolean }) => Promise<ExtensionTab>
    update: (updateProperties: { url?: string }) => Promise<ExtensionTab>
  }
  bookmarks?: {
    getTree: () => Promise<ExtensionBookmarkNode[]>
  }
  permissions?: {
    contains: (permissions: { permissions?: string[]; origins?: string[] }) => Promise<boolean>
    request: (permissions: { permissions?: string[]; origins?: string[] }) => Promise<boolean>
  }
  storage?: {
    local: ExtensionStorageArea
  }
}

export const PENDING_LINKS_STORAGE_KEY = 'itabs_ext_pending_links_v1'
export const EXT_MESSAGE_PENDING_LINKS_UPDATED = 'itabs:pending-links-updated'

const BROWSER_INTERNAL_PROTOCOL_RE = /^(chrome|edge|brave|vivaldi|opera|about|moz-extension|chrome-extension):/i

export function getExtensionApi(): ExtensionApi | null {
  const g = globalThis as unknown as { browser?: ExtensionApi; chrome?: ExtensionApi }
  const api = g.chrome ?? g.browser
  if (!api?.runtime?.id) return null
  return api
}

/**
 * 读取扩展 i18n 文案（extension/_locales/<lang>/messages.json），
 * 非扩展环境或未配套语言时回退到中文默认值。
 */
export function getExtensionI18nMessage(key: string, fallback: string): string {
  try {
    const text = getExtensionApi()?.i18n?.getMessage(key)?.trim()
    return text || fallback
  } catch {
    return fallback
  }
}

/**
 * 判断当前是否运行于浏览器扩展环境（Chrome / Edge / Firefox MV3）
 */
export function isExtensionRuntime(): boolean {
  if (import.meta.env.VITE_TARGET === 'extension') return true
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol
    if (
      proto === 'chrome-extension:' ||
      proto === 'moz-extension:' ||
      proto === 'safari-web-extension:'
    ) {
      return true
    }
  }
  return Boolean(getExtensionApi())
}

export function getExtensionBrowserKind(): 'chrome' | 'firefox' {
  if (import.meta.env.VITE_EXT_BROWSER === 'firefox') return 'firefox'
  if (typeof window !== 'undefined' && window.location.protocol === 'moz-extension:') {
    return 'firefox'
  }
  return 'chrome'
}

export function isBrowserInternalUrl(rawUrl: string): boolean {
  return BROWSER_INTERNAL_PROTOCOL_RE.test(rawUrl.trim())
}

/**
 * 统一打开外部/浏览器内部链接：
 * - 扩展模式下支持 chrome:// / edge:// / about: 等浏览器内部页（普通 window.open 会被拦截）
 * - 常规 http/https 链接保持原行为
 */
export function openExternalUrl(url: string, openInNewTab: boolean): void {
  const ext = getExtensionApi()
  if (ext?.tabs && isBrowserInternalUrl(url)) {
    if (openInNewTab) {
      void ext.tabs.create({ url }).catch(() => undefined)
    } else {
      void ext.tabs.update({ url }).catch(() => {
        void ext.tabs?.create({ url }).catch(() => undefined)
      })
    }
    return
  }

  if (openInNewTab) {
    window.open(url, '_blank', 'noopener,noreferrer')
  } else {
    window.location.href = url
  }
}

/**
 * 从扩展弹窗或页面打开新的 itabs 新标签页
 */
export async function openExtensionNewTab(): Promise<void> {
  const ext = getExtensionApi()
  if (ext?.tabs && ext.runtime?.getURL) {
    const newTabUrl = ext.runtime.getURL('index.html')
    await ext.tabs.create({ url: newTabUrl })
    return
  }
  window.open('index.html', '_blank', 'noopener,noreferrer')
}

/**
 * Chrome / Edge MV3 原生 _favicon 接口 URL（需 manifest 声明 favicon 权限，Firefox 不支持）
 */
export function getBrowserFaviconUrl(siteUrl: string, size = 128): string | undefined {
  if (getExtensionBrowserKind() === 'firefox') return undefined
  const ext = getExtensionApi()
  if (!ext?.runtime?.getURL) return undefined
  try {
    const url = new URL(ext.runtime.getURL('/_favicon/'))
    url.searchParams.set('pageUrl', siteUrl)
    url.searchParams.set('size', String(size))
    return url.toString()
  } catch {
    return undefined
  }
}

/**
 * 获取当前激活的浏览器标签页信息（用于工具栏弹窗一键收藏）
 */
export async function getCurrentActiveTab(): Promise<ExtensionTab | null> {
  const ext = getExtensionApi()
  if (!ext?.tabs?.query) return null
  try {
    const tabs = await ext.tabs.query({ active: true, currentWindow: true })
    return tabs[0] ?? null
  } catch {
    return null
  }
}

// ===== 浏览器原生书签权限与读取 =====

export function supportsNativeBookmarksImport(): boolean {
  const ext = getExtensionApi()
  return Boolean(ext && (ext.bookmarks || ext.permissions))
}

export async function hasBookmarksPermission(): Promise<boolean> {
  const ext = getExtensionApi()
  if (!ext) return false
  if (ext.bookmarks?.getTree) return true
  if (!ext.permissions?.contains) return false
  try {
    return await ext.permissions.contains({ permissions: ['bookmarks'] })
  } catch {
    return false
  }
}

export async function requestBookmarksPermission(): Promise<boolean> {
  const ext = getExtensionApi()
  if (!ext) return false
  if (ext.bookmarks?.getTree) return true
  if (!ext.permissions?.request) return false
  try {
    return await ext.permissions.request({ permissions: ['bookmarks'] })
  } catch {
    return false
  }
}

function makeShortText(title: string): string {
  const clean = title.trim()
  if (!clean) return 'W'
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 2)
  return clean.slice(0, 3).toUpperCase()
}

export async function readBrowserBookmarkGroups(): Promise<ParsedBookmarkGroup[]> {
  const ext = getExtensionApi()
  if (!ext) {
    throw new Error('当前非浏览器扩展环境，无法直接读取浏览器书签')
  }

  let granted = await hasBookmarksPermission()
  if (!granted) {
    granted = await requestBookmarksPermission()
  }
  if (!granted) {
    throw new Error('未授予浏览器书签读取权限，已取消导入')
  }

  const freshExt = getExtensionApi()
  if (!freshExt?.bookmarks?.getTree) {
    throw new Error('当前浏览器不支持读取书签接口，请改用 HTML 导入')
  }

  const roots = await freshExt.bookmarks.getTree()
  const groupMap = new Map<string, LinkItem[]>()

  function addBookmarkLink(groupName: string, title: string, url: string) {
    if (!/^https?:\/\//i.test(url)) return
    let fallbackHost = url
    try {
      fallbackHost = new URL(url).hostname
    } catch {
      return
    }
    const proxyFavicon = buildIconProxyUrl(url)
    if (!proxyFavicon) return

    const normalizedGroup = groupName.trim() || '书签栏'
    const list = groupMap.get(normalizedGroup) ?? []
    list.push({
      id: `bm-${crypto.randomUUID().slice(0, 8)}`,
      type: 'link',
      title: title.trim().slice(0, 60) || fallbackHost,
      url,
      size: '1x1',
      icon: {
        mode: 'favicon',
        src: proxyFavicon,
        text: makeShortText(title || fallbackHost),
        bgColor: findBrandByUrl(url)?.bgColor || '#ffffff',
        textColor: '#ffffff',
      },
    })
    groupMap.set(normalizedGroup, list)
  }

  function walk(node: ExtensionBookmarkNode, currentFolder: string, depth: number) {
    if (node.url) {
      addBookmarkLink(currentFolder, node.title || '', node.url)
      return
    }
    const nextFolder = depth === 0 ? currentFolder : node.title?.trim() || currentFolder
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child, nextFolder, depth + 1)
      }
    }
  }

  for (const root of roots) {
    walk(root, '浏览器书签', 0)
  }

  return Array.from(groupMap.entries())
    .filter(([, links]) => links.length > 0)
    .map(([name, links]) => ({ name, links }))
}

// ===== 后台右键菜单收藏队列同步 =====

export async function drainPendingExtensionLinks(): Promise<PendingExtensionLink[]> {
  const ext = getExtensionApi()
  if (!ext?.storage?.local) return []
  try {
    const result = await ext.storage.local.get(PENDING_LINKS_STORAGE_KEY)
    const raw = result[PENDING_LINKS_STORAGE_KEY]
    if (!Array.isArray(raw) || raw.length === 0) return []
    await ext.storage.local.remove(PENDING_LINKS_STORAGE_KEY)
    return raw.filter(
      (item): item is PendingExtensionLink =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as PendingExtensionLink).url === 'string' &&
        typeof (item as PendingExtensionLink).title === 'string',
    )
  } catch {
    return []
  }
}

export function subscribePendingExtensionLinks(onUpdate: () => void): () => void {
  const ext = getExtensionApi()
  if (!ext?.runtime?.onMessage) return () => undefined

  const listener = (message: unknown) => {
    if (
      message &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === EXT_MESSAGE_PENDING_LINKS_UPDATED
    ) {
      onUpdate()
    }
  }
  ext.runtime.onMessage.addListener(listener)
  return () => {
    ext.runtime?.onMessage?.removeListener(listener)
  }
}
