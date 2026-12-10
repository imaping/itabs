import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { findBrandByUrl } from '@shared/brands'
import { isAddIconItem, isAddIconUrl, isBuiltinShortcutUrl } from '@shared/builtinLinks'
import { buildIconProxyUrl, isManagedIconUrl } from '@shared/icon'
import { createDefaultWorkspace, DEFAULT_SETTINGS } from '@shared/presets'
import type { GridLayoutMode } from '@shared/grid'
import {
  DEFAULT_WALLPAPER_GRADIENT,
  ItabBackupEnvelopeSchema,
  WorkspacePayloadSchema,
  type BackupModuleKey,
  type FolderItem,
  type GridSize,
  type ItabBackupEnvelope,
  type LinkItem,
  type NavGroup,
  type SearchEngine,
  type Settings,
  type WebDavConfig,
  type WidgetItem,
  type WorkspacePayload,
} from '@shared/schema'
import { clearIconStatusByPrefix } from '@/utils/iconCache'
import { drainPendingExtensionLinks, isExtensionRuntime } from '@/utils/extension'
import { invalidateExtensionIconCache } from '@/utils/extensionIcon'
import type { SyncRuntimeStatus } from '@/utils/sync/types'
import { loadWebDavConfig, saveWebDavConfig, webDavSyncAdapter } from '@/utils/sync/webdav'
import { createWidgetItem, isSizeSupportedByWidget } from '@/widgets/registry'
import { useUiStore } from './useUiStore'

const STORAGE_KEY = 'itabs_workspace_cache_v1'
const REVISION_KEY = 'itabs_workspace_revision_v1'
const UPDATED_AT_KEY = 'itabs_workspace_updated_at_v1'

export type BackupModuleSelection = Record<BackupModuleKey, boolean>

function pinAddIconToTail(group: NavGroup) {
  if (!group.items.length) return
  const tailItems = group.items.filter((item) => isAddIconItem(item))
  if (tailItems.length === 0) return
  const firstTailIdx = group.items.findIndex((item) => isAddIconItem(item))
  if (firstTailIdx === group.items.length - tailItems.length) return
  for (let i = group.items.length - 1; i >= 0; i--) {
    if (isAddIconItem(group.items[i])) {
      group.items.splice(i, 1)
    }
  }
  group.items.push(...tailItems)
}

function loadLocalWorkspace(): WorkspacePayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed = WorkspacePayloadSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return createDefaultWorkspace()
    for (const g of parsed.data.groups) {
      pinAddIconToTail(g)
    }
    return parsed.data
  } catch {
    return createDefaultWorkspace()
  }
}

/**
 * 深拷贝纯 JSON 数据并彻底剥离 Vue 3 响应式 Proxy（原生 structuredClone 无法克隆 Proxy 对象）
 */
function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function sanitizeSettingsForPortableExport(settings: Settings): Settings {
  const cloned = clonePlain(settings)
  // 本机 IndexedDB 壁纸仅保存于当前浏览器，不随导出/同步文件迁移
  if (cloned.wallpaper.mode === 'local') {
    cloned.wallpaper.mode = 'gradient'
    cloned.wallpaper.value = DEFAULT_WALLPAPER_GRADIENT
  }
  return cloned
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const payload = ref<WorkspacePayload>(loadLocalWorkspace())
  const localRevision = ref<number>(Number(localStorage.getItem(REVISION_KEY) || 1))
  const updatedAt = ref<number>(Number(localStorage.getItem(UPDATED_AT_KEY) || Date.now()))
  const webDavConfig = ref<WebDavConfig>(loadWebDavConfig())
  const syncStatus = ref<SyncRuntimeStatus>(
    webDavConfig.value.enabled
      ? webDavConfig.value.lastSyncAt
        ? 'synced'
        : 'ready'
      : 'local-only',
  )
  const lastSyncError = ref<string>('')

  let syncDebounceTimer: number | null = null

  const isWebDavActive = computed(
    () => webDavConfig.value.enabled && Boolean(webDavConfig.value.endpoint.trim()),
  )

  const groups = computed(() => payload.value.groups)
  const settings = computed(() => payload.value.settings)
  // 自由布局（sparse）：icon.autoSort=false 时保留每个图标的自定义坐标
  const gridLayoutMode = computed<GridLayoutMode>(() =>
    payload.value.settings.icon.autoSort === false ? 'sparse' : 'dense',
  )
  const isFreeLayout = computed(() => gridLayoutMode.value === 'sparse')
  const searchEngines = computed(() => payload.value.searchEngines)
  const enabledEngines = computed(() => payload.value.searchEngines.filter((e) => e.enabled))
  const currentEngine = computed(() => {
    return (
      payload.value.searchEngines.find((e) => e.id === payload.value.selectedEngineId && e.enabled) ||
      enabledEngines.value[0] ||
      payload.value.searchEngines[0]
    )
  })

  function persistLocal() {
    const now = Date.now()
    updatedAt.value = now
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload.value))
      localStorage.setItem(REVISION_KEY, String(localRevision.value))
      localStorage.setItem(UPDATED_AT_KEY, String(now))
    } catch {
      useUiStore().notify('浏览器本地存储空间不足，请导出备份后清理多余数据', 'error', 4000)
    }
  }

  function ensureActiveGroupValid() {
    const ui = useUiStore()
    const exists = payload.value.groups.some((g) => g.id === ui.activeGroupId)
    if (!exists && payload.value.groups[0]) {
      ui.setActiveGroup(payload.value.groups[0].id)
    }
  }

  function clearAutoSyncTimer() {
    if (syncDebounceTimer !== null) {
      window.clearTimeout(syncDebounceTimer)
      syncDebounceTimer = null
    }
  }

  /**
   * 统一本地提交入口：立即落盘 localStorage，并在启用自动同步时触发防抖上传（2s 防抖，避免触发坚果云等频控）
   */
  function commitLocalChange(options?: { skipAutoSync?: boolean }) {
    localRevision.value += 1
    persistLocal()

    if (
      !options?.skipAutoSync &&
      webDavConfig.value.enabled &&
      webDavConfig.value.autoSync &&
      webDavConfig.value.endpoint.trim() &&
      webDavSyncAdapter.isReady
    ) {
      clearAutoSyncTimer()
      syncDebounceTimer = window.setTimeout(() => {
        syncDebounceTimer = null
        void pushToWebDav(true)
      }, 2000)
    }
  }

  // ===== WebDAV 同步配置与操作 =====
  function updateWebDavConfig(patch: Partial<WebDavConfig>) {
    webDavConfig.value = saveWebDavConfig({
      ...webDavConfig.value,
      ...patch,
    })
    if (!webDavConfig.value.enabled) {
      clearAutoSyncTimer()
      syncStatus.value = 'local-only'
      lastSyncError.value = ''
    } else if (syncStatus.value === 'local-only') {
      syncStatus.value = webDavConfig.value.lastSyncAt ? 'synced' : 'ready'
    }
  }

  async function testWebDavConnection() {
    const res = await webDavSyncAdapter.testConnection(webDavConfig.value)
    if (res.ok) {
      lastSyncError.value = ''
      if (webDavConfig.value.enabled && syncStatus.value === 'error') {
        syncStatus.value = webDavConfig.value.lastSyncAt ? 'synced' : 'ready'
      }
      useUiStore().notify(res.message, 'success', 3200)
    } else {
      lastSyncError.value = res.message
      useUiStore().notify(res.message, 'error', 4200)
    }
    return res
  }

  async function pushToWebDav(silent = false) {
    clearAutoSyncTimer()
    const envelope = buildBackupEnvelope(['links', 'widgets', 'settings', 'searchEngines'])
    syncStatus.value = 'syncing'
    const res = await webDavSyncAdapter.push(webDavConfig.value, envelope)
    if (res.ok) {
      syncStatus.value = 'synced'
      lastSyncError.value = ''
      updateWebDavConfig({ enabled: true, lastSyncAt: res.syncedAt ?? Date.now() })
      if (!silent) useUiStore().notify(res.message, 'success')
    } else {
      syncStatus.value = 'error'
      lastSyncError.value = res.message
      if (!silent) useUiStore().notify(res.message, 'error', 4200)
    }
    return res
  }

  async function pullFromWebDav() {
    clearAutoSyncTimer()
    syncStatus.value = 'syncing'
    const res = await webDavSyncAdapter.pull(webDavConfig.value)
    if (res.ok && res.data) {
      importBackupData(res.data, { skipAutoSync: true, silent: true })
      syncStatus.value = 'synced'
      lastSyncError.value = ''
      updateWebDavConfig({ enabled: true, lastSyncAt: res.syncedAt ?? Date.now() })
      useUiStore().notify(res.message, 'success')
    } else {
      syncStatus.value = 'error'
      lastSyncError.value = res.message
      useUiStore().notify(res.message, 'error', 4200)
    }
    return res
  }

  // ===== 分组操作 =====
  function addGroup(name: string, icon: string) {
    const id = `group-${crypto.randomUUID().slice(0, 8)}`
    payload.value.groups.push({ id, name: name.trim() || '新分组', icon, items: [] })
    useUiStore().setActiveGroup(id)
    commitLocalChange()
  }

  function updateGroup(groupId: string, patch: { name?: string; icon?: string }) {
    const target = payload.value.groups.find((g) => g.id === groupId)
    if (!target) return
    if (patch.name !== undefined) target.name = patch.name.trim() || target.name
    if (patch.icon !== undefined) target.icon = patch.icon
    commitLocalChange()
  }

  function deleteGroup(groupId: string) {
    if (payload.value.groups.length <= 1) {
      useUiStore().notify('至少需要保留一个分组', 'error')
      return
    }
    payload.value.groups = payload.value.groups.filter((g) => g.id !== groupId)
    ensureActiveGroupValid()
    commitLocalChange()
  }

  function reorderGroups(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return
    const list = payload.value.groups
    if (fromIndex >= list.length || toIndex >= list.length) return
    const [moved] = list.splice(fromIndex, 1)
    list.splice(toIndex, 0, moved)
    commitLocalChange()
  }

  // ===== 网址图标与文件夹操作 =====
  function findGroup(groupId: string): NavGroup | undefined {
    return payload.value.groups.find((g) => g.id === groupId)
  }

  function addLink(groupId: string, linkData: Omit<LinkItem, 'id' | 'type'>, folderId?: string): boolean {
    const group = findGroup(groupId)
    if (!group) return false

    const addingAddIcon = isAddIconUrl(linkData.url)
    if (addingAddIcon) {
      if (folderId) {
        useUiStore().notify('「添加图标」仅支持放置在桌面分组中', 'info')
        return false
      }
      if (group.items.some((item) => isAddIconItem(item))) {
        useUiStore().notify('当前分组已有「添加图标」', 'info')
        return false
      }
    }

    const newLink: LinkItem = {
      ...linkData,
      size: addingAddIcon ? '1x1' : linkData.size,
      id: `link-${crypto.randomUUID().slice(0, 8)}`,
      type: 'link',
    }

    if (folderId) {
      const folder = group.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
      if (folder) {
        folder.children.push(newLink)
        commitLocalChange()
        return true
      }
    }

    group.items.push(newLink)
    pinAddIconToTail(group)
    commitLocalChange()
    return true
  }

  function updateLink(groupId: string, linkId: string, updated: LinkItem, folderId?: string) {
    const group = findGroup(groupId)
    if (!group) return

    if (folderId) {
      const folder = group.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
      if (!folder) return
      const idx = folder.children.findIndex((c) => c.id === linkId)
      if (idx !== -1) folder.children[idx] = { ...updated, type: 'link' }
    } else {
      const idx = group.items.findIndex((i) => i.id === linkId)
      if (idx !== -1) group.items[idx] = { ...updated, type: 'link' }
    }
    commitLocalChange()
  }

  // 拖拽过程中实时重排（静默更新内存，松手时统一 commitDragSync）
  function reorderItemsLive(groupId: string, draggedId: string, targetId: string): boolean {
    if (draggedId === targetId) return false
    const group = findGroup(groupId)
    if (!group) return false
    const fromIdx = group.items.findIndex((i) => i.id === draggedId)
    const toIdx = group.items.findIndex((i) => i.id === targetId)
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return false
    if (isAddIconItem(group.items[fromIdx]) || isAddIconItem(group.items[toIdx])) return false
    const [moved] = group.items.splice(fromIdx, 1)
    group.items.splice(toIdx, 0, moved)
    pinAddIconToTail(group)
    return true
  }

  function reorderFolderChildrenLive(
    groupId: string,
    folderId: string,
    draggedId: string,
    targetId: string,
  ): boolean {
    if (draggedId === targetId) return false
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!folder) return false
    const fromIdx = folder.children.findIndex((c) => c.id === draggedId)
    const toIdx = folder.children.findIndex((c) => c.id === targetId)
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return false
    const [moved] = folder.children.splice(fromIdx, 1)
    folder.children.splice(toIdx, 0, moved)
    return true
  }

  function normalizeFolderAfterRemoval(group: NavGroup, folderId: string) {
    const folderIdx = group.items.findIndex((i) => i.id === folderId)
    if (folderIdx === -1) return
    const folder = group.items[folderIdx]
    if (folder.type !== 'folder') return

    if (folder.children.length === 0) {
      group.items.splice(folderIdx, 1)
      if (useUiStore().openFolderRef?.folderId === folderId) {
        useUiStore().closeFolder()
      }
    } else if (folder.children.length === 1) {
      // 仿 go.itab.link：文件夹仅剩 1 个图标时自动解散还原为独立图标
      const [onlyChild] = folder.children
      group.items.splice(folderIdx, 1, { ...onlyChild, size: '1x1' })
      if (useUiStore().openFolderRef?.folderId === folderId) {
        useUiStore().closeFolder()
      }
    }
  }

  function dissolveFolder(groupId: string, folderId: string) {
    const group = findGroup(groupId)
    if (!group) return
    const idx = group.items.findIndex((i) => i.id === folderId)
    if (idx === -1) return
    const target = group.items[idx]
    if (target.type !== 'folder') return

    const released = target.children.map((c) => ({ ...c, size: '1x1' as GridSize }))
    group.items.splice(idx, 1, ...released)
    pinAddIconToTail(group)
    if (useUiStore().openFolderRef?.folderId === folderId) {
      useUiStore().closeFolder()
    }
    commitLocalChange()
    useUiStore().notify(`已释放文件夹「${target.title}」`, 'success')
  }

  function commitDragSync() {
    commitLocalChange()
  }

  function deleteItem(groupId: string, itemId: string, folderId?: string) {
    const group = findGroup(groupId)
    if (!group) return

    if (folderId) {
      const folder = group.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
      if (!folder) return
      folder.children = folder.children.filter((c) => c.id !== itemId)
      normalizeFolderAfterRemoval(group, folderId)
    } else {
      group.items = group.items.filter((i) => i.id !== itemId)
    }
    commitLocalChange()
  }

  function setItemSize(groupId: string, itemId: string, size: GridSize) {
    const group = findGroup(groupId)
    if (!group) return
    const item = group.items.find((i) => i.id === itemId)
    if (!item) return
    if (item.type === 'folder') {
      // 文件夹与网址图标共用全套尺寸：1×1 / 2×1 / 1×2 / 2×2 / 4×2
      item.size = size
    } else if (item.type === 'widget') {
      if (!isSizeSupportedByWidget(item.widgetId, size)) return
      item.size = size
    } else if (isAddIconItem(item)) {
      item.size = '1x1'
    } else {
      item.size = size
    }
    commitLocalChange()
  }

  // ===== 小组件操作 =====
  function addWidget(
    groupId: string,
    widgetId: string,
    options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
  ): WidgetItem | null {
    const group = findGroup(groupId)
    if (!group) return null
    const widget = createWidgetItem(widgetId, options)
    if (!widget) {
      useUiStore().notify(`未找到小组件：${widgetId}`, 'error')
      return null
    }
    group.items.push(widget)
    pinAddIconToTail(group)
    commitLocalChange()
    return widget
  }

  function updateWidgetConfig(groupId: string, itemId: string, config: Record<string, unknown>) {
    const group = findGroup(groupId)
    const widget = group?.items.find((i): i is WidgetItem => i.id === itemId && i.type === 'widget')
    if (!widget) return
    widget.config = { ...config }
    commitLocalChange()
  }

  function updateWidgetTitle(groupId: string, itemId: string, title: string) {
    const group = findGroup(groupId)
    const widget = group?.items.find((i): i is WidgetItem => i.id === itemId && i.type === 'widget')
    if (!widget) return
    widget.title = title.trim().slice(0, 60) || widget.title
    commitLocalChange()
  }

  function createFolder(groupId: string, title = '新文件夹', initialLinks: LinkItem[] = []) {
    const group = findGroup(groupId)
    if (!group) return
    const folder: FolderItem = {
      id: `folder-${crypto.randomUUID().slice(0, 8)}`,
      type: 'folder',
      title,
      size: '1x1',
      children: initialLinks,
    }
    group.items.push(folder)
    pinAddIconToTail(group)
    commitLocalChange()
    return folder
  }

  function renameFolder(groupId: string, folderId: string, title: string) {
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!folder) return
    folder.title = title.trim() || '文件夹'
    commitLocalChange()
  }

  /**
   * 静默跨分组迁移：仅更新内存，供拖拽过程中实时调用（松手时统一 commitDragSync）
   */
  function moveItemToGroupLive(fromGroupId: string, itemId: string, toGroupId: string): boolean {
    if (fromGroupId === toGroupId) return false
    const fromGroup = findGroup(fromGroupId)
    const toGroup = findGroup(toGroupId)
    if (!fromGroup || !toGroup) return false

    const idx = fromGroup.items.findIndex((i) => i.id === itemId)
    if (idx === -1) return false
    if (isAddIconItem(fromGroup.items[idx])) return false

    const [item] = fromGroup.items.splice(idx, 1)
    toGroup.items.push(item)
    pinAddIconToTail(toGroup)
    return true
  }

  function moveItemToGroup(fromGroupId: string, itemId: string, toGroupId: string) {
    if (!moveItemToGroupLive(fromGroupId, itemId, toGroupId)) return
    const toGroup = findGroup(toGroupId)
    commitLocalChange()
    useUiStore().notify(`已移动到「${toGroup?.name || '分组'}」`, 'success')
  }

  function reorderItems(groupId: string, draggedId: string, targetId: string) {
    if (draggedId === targetId) return
    const group = findGroup(groupId)
    if (!group) return

    const fromIdx = group.items.findIndex((i) => i.id === draggedId)
    const toIdx = group.items.findIndex((i) => i.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return
    if (isAddIconItem(group.items[fromIdx]) || isAddIconItem(group.items[toIdx])) return

    const [moved] = group.items.splice(fromIdx, 1)
    group.items.splice(toIdx, 0, moved)
    pinAddIconToTail(group)
    commitLocalChange()
  }

  /**
   * 拖入合并：
   * - 图标拖到文件夹上 -> 放入该文件夹（返回该文件夹）
   * - 图标拖到另一个图标中心 -> 自动合并创建新文件夹（返回新文件夹）
   */
  function mergeIntoFolder(groupId: string, draggedId: string, targetId: string, silent = false): FolderItem | null {
    if (draggedId === targetId) return null
    const group = findGroup(groupId)
    if (!group) return null

    const draggedIdx = group.items.findIndex((i) => i.id === draggedId)
    const targetIdx = group.items.findIndex((i) => i.id === targetId)
    if (draggedIdx === -1 || targetIdx === -1) return null

    const dragged = group.items[draggedIdx]
    const target = group.items[targetIdx]
    if (dragged.type !== 'link') return null
    if (isAddIconItem(dragged) || isAddIconItem(target)) return null

    if (target.type === 'folder') {
      group.items.splice(draggedIdx, 1)
      target.children.push({ ...dragged, size: '1x1' })
      commitLocalChange()
      if (!silent) useUiStore().notify(`已移入「${target.title}」`, 'success', 1400)
      return target
    }

    if (target.type === 'link') {
      const folder: FolderItem = {
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        type: 'folder',
        title: '文件夹',
        size: '1x1',
        children: [
          { ...target, size: '1x1' },
          { ...dragged, size: '1x1' },
        ],
      }
      group.items[targetIdx] = folder
      const removeIdx = group.items.findIndex((i) => i.id === draggedId)
      if (removeIdx !== -1) group.items.splice(removeIdx, 1)
      commitLocalChange()
      if (!silent) useUiStore().notify('已合并为文件夹', 'success', 1400)
      return folder
    }
    return null
  }

  function extractFromFolder(groupId: string, folderId: string, linkId: string, silent = false): LinkItem | null {
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!group || !folder) return null

    const idx = folder.children.findIndex((c) => c.id === linkId)
    if (idx === -1) return null
    const [link] = folder.children.splice(idx, 1)
    group.items.push(link)
    normalizeFolderAfterRemoval(group, folderId)
    pinAddIconToTail(group)
    if (!silent) {
      commitLocalChange()
      useUiStore().notify('已移出到桌面', 'success', 1400)
    }
    return link
  }

  function reorderFolderChildren(groupId: string, folderId: string, draggedId: string, targetId: string) {
    if (draggedId === targetId) return
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!folder) return

    const fromIdx = folder.children.findIndex((c) => c.id === draggedId)
    const toIdx = folder.children.findIndex((c) => c.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return

    const [moved] = folder.children.splice(fromIdx, 1)
    folder.children.splice(toIdx, 0, moved)
    commitLocalChange()
  }

  // ===== 搜索引擎与设置 =====
  function selectSearchEngine(engineId: string) {
    payload.value.selectedEngineId = engineId
    commitLocalChange()
  }

  function cycleSearchEngine() {
    const list = enabledEngines.value
    if (list.length <= 1) return
    const idx = list.findIndex((e) => e.id === currentEngine.value?.id)
    const next = list[(idx + 1) % list.length]
    selectSearchEngine(next.id)
  }

  function toggleSearchEngine(engineId: string) {
    const target = payload.value.searchEngines.find((e) => e.id === engineId)
    if (!target) return
    if (target.enabled && enabledEngines.value.length <= 1) {
      useUiStore().notify('至少保留一个启用的搜索引擎', 'error')
      return
    }
    target.enabled = !target.enabled
    if (!target.enabled && payload.value.selectedEngineId === engineId) {
      payload.value.selectedEngineId = enabledEngines.value[0]?.id || payload.value.searchEngines[0].id
    }
    commitLocalChange()
  }

  function addCustomSearchEngine(engine: Omit<SearchEngine, 'id'>) {
    const id = `engine-${crypto.randomUUID().slice(0, 8)}`
    payload.value.searchEngines.push({ ...engine, id, enabled: true })
    payload.value.selectedEngineId = id
    commitLocalChange()
  }

  function deleteSearchEngine(engineId: string) {
    if (payload.value.searchEngines.length <= 1) return
    payload.value.searchEngines = payload.value.searchEngines.filter((e) => e.id !== engineId)
    if (payload.value.selectedEngineId === engineId) {
      payload.value.selectedEngineId = enabledEngines.value[0]?.id || payload.value.searchEngines[0].id
    }
    commitLocalChange()
  }

  function updateSettings(mutator: (draft: Settings) => void) {
    mutator(payload.value.settings)
    commitLocalChange()
  }

  function toggleLayoutMode() {
    payload.value.settings.layoutMode =
      payload.value.settings.layoutMode === 'grid' ? 'minimal' : 'grid'
    commitLocalChange()
  }

  // ===== 自由布局 / 自动整理（对标 go.itab.link 右键菜单） =====
  /**
   * 切换布局模式：autoSort=true 自动整理（紧凑、无空隙）；false 自由布局（固定坐标、允许留白）
   * 切回自动整理时清空全部坐标，由网格重新紧凑排布
   */
  function setAutoSort(enabled: boolean) {
    const ui = useUiStore()
    const freeLayout = !enabled
    if (payload.value.settings.icon.autoSort === enabled) {
      ui.notify(freeLayout ? '当前已是自由布局' : '当前已是自动整理模式', 'info')
      return
    }
    payload.value.settings.icon.autoSort = enabled
    if (enabled) {
      for (const group of payload.value.groups) {
        for (const item of group.items) {
          delete item.pos
        }
      }
    }
    commitLocalChange()
    ui.notify(
      freeLayout ? '已开启自由布局，拖动图标可自由摆放' : '已关闭自由布局，图标将自动整理排列',
      'success',
      2600,
    )
  }

  function toggleAutoSort() {
    setAutoSort(!payload.value.settings.icon.autoSort)
  }

  /** 拖拽过程中实时写入自由布局坐标（静默，松手时统一 commitDragSync） */
  function setItemPosLive(groupId: string, itemId: string, x: number, y: number): boolean {
    const item = findGroup(groupId)?.items.find((i) => i.id === itemId)
    if (!item) return false
    if (item.pos?.x === x && item.pos?.y === y) return false
    item.pos = { x, y }
    return true
  }

  /** 将网格实际算出的坐标回写到配置（新增图标、改尺寸、跨设备还原时自动校正） */
  function syncItemPositions(
    groupId: string,
    placements: ReadonlyArray<{ id: string; x: number; y: number }>,
  ) {
    if (!isFreeLayout.value) return
    const group = findGroup(groupId)
    if (!group) return
    let changed = false
    for (const placement of placements) {
      const item = group.items.find((i) => i.id === placement.id)
      if (!item) continue
      if (item.pos?.x === placement.x && item.pos?.y === placement.y) continue
      item.pos = { x: placement.x, y: placement.y }
      changed = true
    }
    if (changed) commitLocalChange()
  }

  function importBookmarkGroups(
    importedGroups: Array<{ name: string; links: LinkItem[] }>,
    mode: 'new-groups' | 'folders-in-current',
  ) {
    const ui = useUiStore()

    if (mode === 'new-groups') {
      for (const g of importedGroups) {
        payload.value.groups.push({
          id: `group-${crypto.randomUUID().slice(0, 8)}`,
          name: g.name.slice(0, 24),
          icon: 'Bookmark',
          items: g.links,
        })
      }
    } else {
      const targetGroup = findGroup(ui.activeGroupId) || payload.value.groups[0]
      for (const g of importedGroups) {
        targetGroup.items.push({
          id: `folder-${crypto.randomUUID().slice(0, 8)}`,
          type: 'folder',
          title: g.name.slice(0, 24),
          size: '1x1',
          children: g.links,
        })
      }
      pinAddIconToTail(targetGroup)
    }

    commitLocalChange()
    ui.notify(`成功导入 ${importedGroups.reduce((sum, g) => sum + g.links.length, 0)} 条书签`, 'success')
  }

  // ===== 分模块导出 / 导入备份（对标 go.itab.link .itabdata） =====
  function buildBackupEnvelope(modules: BackupModuleKey[]): ItabBackupEnvelope {
    const selected = new Set<BackupModuleKey>(modules)
    const includeLinks = selected.has('links')
    const includeWidgets = selected.has('widgets')

    const data: ItabBackupEnvelope['data'] = {}

    if (includeLinks || includeWidgets) {
      data.groups = payload.value.groups.map((g) => ({
        ...g,
        items: clonePlain(
          g.items.filter((item) => {
            if (item.type === 'widget') return includeWidgets
            return includeLinks
          }),
        ),
      }))
    }

    if (selected.has('settings')) {
      data.settings = sanitizeSettingsForPortableExport(payload.value.settings)
    }

    if (selected.has('searchEngines')) {
      data.searchEngines = clonePlain(payload.value.searchEngines)
      data.selectedEngineId = payload.value.selectedEngineId
    }

    return {
      format: 'itabs-backup',
      version: 1,
      exportedAt: Date.now(),
      modules: Array.from(selected),
      data,
    }
  }

  function mergeImportedGroups(
    importedGroups: NavGroup[],
    includeLinks: boolean,
    includeWidgets: boolean,
  ) {
    if (includeLinks && includeWidgets) {
      payload.value.groups = clonePlain(importedGroups)
      payload.value.groups.forEach(pinAddIconToTail)
      return
    }

    if (includeLinks && !includeWidgets) {
      // 仅恢复网站与文件夹：保留现有各分组中的小组件（如倒数日、天气、日历）
      const existingWidgetsByGroup = new Map<string, WidgetItem[]>()
      const orphanWidgets: WidgetItem[] = []
      const importedGroupIds = new Set(importedGroups.map((g) => g.id))

      for (const g of payload.value.groups) {
        const widgets = g.items.filter((i): i is WidgetItem => i.type === 'widget')
        if (widgets.length === 0) continue
        if (importedGroupIds.has(g.id)) {
          existingWidgetsByGroup.set(g.id, clonePlain(widgets))
        } else {
          orphanWidgets.push(...clonePlain(widgets))
        }
      }

      payload.value.groups = importedGroups.map((g, idx) => {
        const linkItems = g.items.filter((i) => i.type !== 'widget')
        const keptWidgets = existingWidgetsByGroup.get(g.id) ?? []
        const extraWidgets = idx === 0 ? orphanWidgets : []
        const nextGroup: NavGroup = {
          ...g,
          items: clonePlain([...extraWidgets, ...keptWidgets, ...linkItems]),
        }
        pinAddIconToTail(nextGroup)
        return nextGroup
      })
      return
    }

    if (!includeLinks && includeWidgets) {
      // 仅恢复小组件数据：保留现有网站与文件夹，更新/合入小组件
      const importedWidgetsByGroup = new Map<string, WidgetItem[]>()
      const fallbackWidgets: WidgetItem[] = []
      const currentGroupIds = new Set(payload.value.groups.map((g) => g.id))

      for (const g of importedGroups) {
        const widgets = g.items.filter((i): i is WidgetItem => i.type === 'widget')
        if (widgets.length === 0) continue
        if (currentGroupIds.has(g.id)) {
          importedWidgetsByGroup.set(g.id, clonePlain(widgets))
        } else {
          fallbackWidgets.push(...clonePlain(widgets))
        }
      }

      payload.value.groups = payload.value.groups.map((g, idx) => {
        const nonWidgets = g.items.filter((i) => i.type !== 'widget')
        const newWidgets = importedWidgetsByGroup.get(g.id)
        const existingWidgets = g.items.filter((i): i is WidgetItem => i.type === 'widget')
        const targetWidgets = newWidgets ?? existingWidgets
        const extra = idx === 0 ? fallbackWidgets : []
        const nextGroup: NavGroup = {
          ...g,
          items: clonePlain([...extra, ...targetWidgets, ...nonWidgets]),
        }
        pinAddIconToTail(nextGroup)
        return nextGroup
      })
    }
  }

  function importBackupData(raw: unknown, options?: { skipAutoSync?: boolean; silent?: boolean }): boolean {
    const ui = useUiStore()

    // 1. 新版分模块 .itabdata 备份格式
    const envelopeParsed = ItabBackupEnvelopeSchema.safeParse(raw)
    if (envelopeParsed.success) {
      const env = envelopeParsed.data
      const modules = new Set<BackupModuleKey>(env.modules)
      const appliedLabels: string[] = []

      if (env.data.groups && (modules.has('links') || modules.has('widgets'))) {
        mergeImportedGroups(env.data.groups, modules.has('links'), modules.has('widgets'))
        if (modules.has('links')) appliedLabels.push('网站图标')
        if (modules.has('widgets')) appliedLabels.push('小组件数据')
      }

      if (env.data.settings && modules.has('settings')) {
        const nextSettings = clonePlain(env.data.settings)
        // 若导入配置指向本机私有壁纸，保留当前壁纸避免跨设备黑屏
        if (nextSettings.wallpaper.mode === 'local') {
          nextSettings.wallpaper = clonePlain(payload.value.settings.wallpaper)
        }
        payload.value.settings = nextSettings
        appliedLabels.push('外观设置')
      }

      if (env.data.searchEngines && modules.has('searchEngines')) {
        payload.value.searchEngines = clonePlain(env.data.searchEngines)
        const candidateId = env.data.selectedEngineId
        if (candidateId && payload.value.searchEngines.some((e) => e.id === candidateId)) {
          payload.value.selectedEngineId = candidateId
        } else {
          payload.value.selectedEngineId = payload.value.searchEngines[0].id
        }
        appliedLabels.push('搜索引擎')
      }

      ensureActiveGroupValid()
      commitLocalChange({ skipAutoSync: options?.skipAutoSync })
      if (!options?.silent) {
        ui.notify(
          appliedLabels.length > 0 ? `已成功恢复：${appliedLabels.join('、')}` : '备份数据已恢复',
          'success',
        )
      }
      return true
    }

    // 2. 向后兼容旧版全量 WorkspacePayload JSON 备份
    const legacyParsed = WorkspacePayloadSchema.safeParse(raw)
    if (legacyParsed.success) {
      const next = legacyParsed.data
      if (next.settings.wallpaper.mode === 'local') {
        next.settings.wallpaper = clonePlain(payload.value.settings.wallpaper)
      }
      next.groups.forEach(pinAddIconToTail)
      payload.value = next
      ensureActiveGroupValid()
      commitLocalChange({ skipAutoSync: options?.skipAutoSync })
      if (!options?.silent) {
        ui.notify('已成功导入备份数据', 'success')
      }
      return true
    }

    if (!options?.silent) {
      ui.notify('备份文件格式不合法，导入失败', 'error')
    }
    return false
  }

  // ===== 拆分重置（对标 go.itab.link） =====
  function resetSettingsOnly() {
    payload.value.settings = clonePlain(DEFAULT_SETTINGS)
    commitLocalChange()
    useUiStore().notify('外观与偏好设置已恢复默认（图标与小组件已保留）', 'success')
  }

  function resetIconsAndGroups() {
    const defaults = createDefaultWorkspace()
    payload.value.groups = defaults.groups
    ensureActiveGroupValid()
    commitLocalChange()
    useUiStore().notify('分组、图标与小组件已恢复默认（外观设置已保留）', 'success')
  }

  /**
   * 一键将当前工作区中的纯色文字图标与旧版外链图标统一升级为边缘代理高清官网图标
   */
  function upgradeTextIconsToFavicon() {
    let updatedCount = 0
    const upgradeLink = (link: LinkItem) => {
      if (link.icon.mode === 'upload' || isBuiltinShortcutUrl(link.url)) return
      const brandBg = findBrandByUrl(link.url)?.bgColor
      const targetBg = brandBg || (link.icon.mode === 'text' ? '#ffffff' : link.icon.bgColor || '#ffffff')
      const needsUpgrade =
        link.icon.mode === 'text' ||
        !link.icon.src ||
        !isManagedIconUrl(link.icon.src) ||
        (Boolean(brandBg) && link.icon.bgColor !== brandBg)
      if (!needsUpgrade) return

      const proxySrc = buildIconProxyUrl(link.url)
      if (!proxySrc) return

      link.icon = {
        ...link.icon,
        mode: 'favicon',
        src: proxySrc,
        bgColor: targetBg,
      }
      updatedCount++
    }

    for (const g of payload.value.groups) {
      for (const item of g.items) {
        if (item.type === 'link') upgradeLink(item)
        else if (item.type === 'folder') item.children.forEach(upgradeLink)
      }
    }

    clearIconStatusByPrefix('/api/icon')
    if (isExtensionRuntime()) {
      void invalidateExtensionIconCache()
    }

    if (updatedCount > 0) {
      commitLocalChange()
      useUiStore().notify(`已将 ${updatedCount} 个网址图标升级为高清官网图标`, 'success')
    } else {
      useUiStore().notify('所有网址图标均已是最优状态，无需更新', 'info')
    }
  }

  /**
   * 跨标签页 / 扩展弹窗同步：当同源其他页面修改 localStorage 时实时刷新内存状态
   */
  function reloadFromLocalStorage() {
    payload.value = loadLocalWorkspace()
    localRevision.value = Number(localStorage.getItem(REVISION_KEY) || 1)
    updatedAt.value = Number(localStorage.getItem(UPDATED_AT_KEY) || Date.now())
    webDavConfig.value = loadWebDavConfig()
    ensureActiveGroupValid()
  }

  /**
   * 消费浏览器扩展后台右键菜单写入的待收藏链接队列
   */
  async function consumePendingExtensionLinks(): Promise<number> {
    if (!isExtensionRuntime()) return 0
    const pending = await drainPendingExtensionLinks()
    if (pending.length === 0) return 0

    const ui = useUiStore()
    const targetGroup = findGroup(ui.activeGroupId) || payload.value.groups[0]
    if (!targetGroup) return 0

    for (const item of pending) {
      const cleanTitle = item.title.trim() || item.url
      const shortText = /^[\u4e00-\u9fa5]/.test(cleanTitle)
        ? cleanTitle.slice(0, 2)
        : cleanTitle.slice(0, 3).toUpperCase()
      const proxySrc = buildIconProxyUrl(item.url)
      targetGroup.items.push({
        id: `link-${crypto.randomUUID().slice(0, 8)}`,
        type: 'link',
        title: cleanTitle.slice(0, 80),
        url: item.url,
        size: '1x1',
        icon: {
          mode: proxySrc ? 'favicon' : 'text',
          src: proxySrc || undefined,
          text: shortText || 'W',
          bgColor: findBrandByUrl(item.url)?.bgColor || '#ffffff',
          textColor: '#ffffff',
        },
      })
    }

    pinAddIconToTail(targetGroup)
    commitLocalChange()

    if (pending.length === 1) {
      ui.notify(`已从右键菜单收藏「${pending[0].title}」`, 'success')
    } else {
      ui.notify(`已从右键菜单收藏 ${pending.length} 个网页`, 'success')
    }
    return pending.length
  }

  function getAllLinksFlat(): Array<{
    groupId: string
    groupName: string
    folderId?: string
    folderTitle?: string
    link: LinkItem
  }> {
    const list: Array<{
      groupId: string
      groupName: string
      folderId?: string
      folderTitle?: string
      link: LinkItem
    }> = []

    for (const group of payload.value.groups) {
      for (const item of group.items) {
        if (item.type === 'link') {
          list.push({ groupId: group.id, groupName: group.name, link: item })
        } else if (item.type === 'folder') {
          for (const child of item.children) {
            list.push({
              groupId: group.id,
              groupName: group.name,
              folderId: item.id,
              folderTitle: item.title,
              link: child,
            })
          }
        }
      }
    }
    return list
  }

  return {
    payload,
    localRevision,
    updatedAt,
    webDavConfig,
    syncStatus,
    lastSyncError,
    isWebDavActive,
    groups,
    settings,
    gridLayoutMode,
    isFreeLayout,
    searchEngines,
    enabledEngines,
    currentEngine,
    updateWebDavConfig,
    testWebDavConnection,
    pushToWebDav,
    pullFromWebDav,
    addGroup,
    updateGroup,
    deleteGroup,
    reorderGroups,
    addLink,
    updateLink,
    addWidget,
    updateWidgetConfig,
    updateWidgetTitle,
    deleteItem,
    setItemSize,
    createFolder,
    renameFolder,
    moveItemToGroup,
    moveItemToGroupLive,
    reorderItems,
    reorderItemsLive,
    mergeIntoFolder,
    extractFromFolder,
    dissolveFolder,
    reorderFolderChildren,
    reorderFolderChildrenLive,
    commitDragSync,
    selectSearchEngine,
    cycleSearchEngine,
    toggleSearchEngine,
    addCustomSearchEngine,
    deleteSearchEngine,
    updateSettings,
    toggleLayoutMode,
    setAutoSort,
    toggleAutoSort,
    setItemPosLive,
    syncItemPositions,
    importBookmarkGroups,
    buildBackupEnvelope,
    importBackupData,
    resetSettingsOnly,
    resetIconsAndGroups,
    upgradeTextIconsToFavicon,
    reloadFromLocalStorage,
    consumePendingExtensionLinks,
    getAllLinksFlat,
  }
})
