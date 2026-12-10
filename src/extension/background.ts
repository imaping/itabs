const PENDING_LINKS_STORAGE_KEY = 'itabs_ext_pending_links_v1'
const EXT_MESSAGE_PENDING_LINKS_UPDATED = 'itabs:pending-links-updated'
const MENU_ADD_PAGE_ID = 'itabs-add-current-page'
const MENU_ADD_LINK_ID = 'itabs-add-target-link'

interface SwTab {
  id?: number
  title?: string
  url?: string
  favIconUrl?: string
}

interface SwContextMenuClickInfo {
  menuItemId: string | number
  linkUrl?: string
  pageUrl?: string
  selectionText?: string
}

interface SwChromeApi {
  runtime?: {
    onInstalled?: { addListener: (cb: () => void) => void }
    sendMessage?: (message: unknown) => Promise<unknown>
  }
  contextMenus?: {
    removeAll?: (cb?: () => void) => void
    create: (props: { id: string; title: string; contexts: string[] }) => void
    onClicked?: { addListener: (cb: (info: SwContextMenuClickInfo, tab?: SwTab) => void) => void }
  }
  storage?: {
    local: {
      get: (keys: string | string[]) => Promise<Record<string, unknown>>
      set: (items: Record<string, unknown>) => Promise<void>
    }
  }
  i18n?: {
    getMessage: (name: string) => string
  }
  action?: {
    setBadgeText?: (details: { text: string; tabId?: number }) => Promise<void> | void
    setBadgeBackgroundColor?: (details: { color: string; tabId?: number }) => Promise<void> | void
  }
}

interface PendingLinkRecord {
  url: string
  title: string
  favIconUrl?: string
  createdAt: number
}

function getSwApi(): SwChromeApi | null {
  const g = globalThis as unknown as { chrome?: SwChromeApi; browser?: SwChromeApi }
  return g.chrome ?? g.browser ?? null
}

/** 读取 i18n 文案，读取失败或未配套语言时回退到中文默认值 */
function i18nText(key: string, fallback: string): string {
  try {
    const text = getSwApi()?.i18n?.getMessage(key)?.trim()
    return text || fallback
  } catch {
    return fallback
  }
}

function registerContextMenus() {
  const api = getSwApi()
  if (!api?.contextMenus) return

  const createAll = () => {
    try {
      api.contextMenus?.create({
        id: MENU_ADD_PAGE_ID,
        title: i18nText('contextMenuAddPage', '收藏当前页面到 itabs'),
        contexts: ['page'],
      })
      api.contextMenus?.create({
        id: MENU_ADD_LINK_ID,
        title: i18nText('contextMenuAddLink', '收藏此链接到 itabs'),
        contexts: ['link'],
      })
    } catch {
      // 忽略重复注册异常
    }
  }

  if (api.contextMenus.removeAll) {
    api.contextMenus.removeAll(createAll)
  } else {
    createAll()
  }
}

async function flashSuccessBadge(tabId?: number) {
  const api = getSwApi()
  if (!api?.action?.setBadgeText) return
  try {
    await api.action.setBadgeBackgroundColor?.({ color: '#10b981', tabId })
    await api.action.setBadgeText({ text: '✓', tabId })
    setTimeout(() => {
      void api.action?.setBadgeText?.({ text: '', tabId })
    }, 1800)
  } catch {
    // 忽略标签页已关闭等异常
  }
}

async function enqueueLink(entry: PendingLinkRecord, tabId?: number) {
  const api = getSwApi()
  if (!api?.storage?.local) return

  try {
    const res = await api.storage.local.get(PENDING_LINKS_STORAGE_KEY)
    const existing = Array.isArray(res[PENDING_LINKS_STORAGE_KEY])
      ? (res[PENDING_LINKS_STORAGE_KEY] as PendingLinkRecord[])
      : []

    const next = [...existing.filter((item) => item.url !== entry.url), entry].slice(-30)
    await api.storage.local.set({ [PENDING_LINKS_STORAGE_KEY]: next })
    await flashSuccessBadge(tabId)

    // 尝试实时通知已打开的 itabs 新标签页（若当前无新标签页则忽略错误，下次打开自动消费）
    try {
      await api.runtime?.sendMessage?.({ type: EXT_MESSAGE_PENDING_LINKS_UPDATED })
    } catch {
      // 无活跃接收页属正常情况
    }
  } catch {
    // 忽略存储写入异常
  }
}

const swApi = getSwApi()

swApi?.runtime?.onInstalled?.addListener(() => {
  registerContextMenus()
})

swApi?.contextMenus?.onClicked?.addListener((info, tab) => {
  const isLinkAction = info.menuItemId === MENU_ADD_LINK_ID && Boolean(info.linkUrl)
  const rawUrl = isLinkAction ? info.linkUrl : info.pageUrl || tab?.url
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return

  let fallbackHost = rawUrl
  try {
    fallbackHost = new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return
  }

  const title = isLinkAction
    ? (info.selectionText?.trim() || fallbackHost).slice(0, 60)
    : (tab?.title?.trim() || fallbackHost).slice(0, 60)

  void enqueueLink(
    {
      url: rawUrl,
      title,
      favIconUrl: isLinkAction ? undefined : tab?.favIconUrl,
      createdAt: Date.now(),
    },
    tab?.id,
  )
})
