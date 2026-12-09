import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { findBrandByUrl } from '@shared/brands'
import { buildIconProxyUrl, isManagedIconUrl } from '@shared/icon'
import { createDefaultWorkspace, DEFAULT_SETTINGS } from '@shared/presets'
import {
  WorkspacePayloadSchema,
  type FolderItem,
  type GridSize,
  type LinkItem,
  type NavGroup,
  type SearchEngine,
  type Settings,
  type WidgetItem,
  type WorkspacePayload,
} from '@shared/schema'
import { api, ApiError } from '@/utils/api'
import { clearIconStatusByPrefix } from '@/utils/iconCache'
import { createWidgetItem, isSizeSupportedByWidget } from '@/widgets/registry'
import { useAuthStore } from './useAuthStore'
import { useUiStore } from './useUiStore'

const STORAGE_KEY = 'mytab_workspace_cache_v1'
const REVISION_KEY = 'mytab_workspace_revision_v1'

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'conflict' | 'error'

function loadCachedWorkspace(): WorkspacePayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed = WorkspacePayloadSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : createDefaultWorkspace()
  } catch {
    return createDefaultWorkspace()
  }
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const payload = ref<WorkspacePayload>(loadCachedWorkspace())
  const revision = ref<number>(Number(localStorage.getItem(REVISION_KEY) || 0))
  const updatedAt = ref<number>(Date.now())
  const syncStatus = ref<SyncStatus>('idle')
  const lastError = ref<string>('')

  let pushTimer: number | null = null

  const groups = computed(() => payload.value.groups)
  const settings = computed(() => payload.value.settings)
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
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload.value))
      localStorage.setItem(REVISION_KEY, String(revision.value))
    } catch {
      // 忽略配额限制异常
    }
  }

  function ensureActiveGroupValid() {
    const ui = useUiStore()
    const exists = payload.value.groups.some((g) => g.id === ui.activeGroupId)
    if (!exists && payload.value.groups[0]) {
      ui.setActiveGroup(payload.value.groups[0].id)
    }
  }

  function requireEditable(): boolean {
    const auth = useAuthStore()
    const ui = useUiStore()
    if (!auth.canEdit) {
      ui.notify('当前为只读浏览模式，请先输入管理密码解锁编辑', 'info')
      ui.showAuthModal = true
      return false
    }
    return true
  }

  async function pullFromCloud(silent = true) {
    try {
      const res = await api.getWorkspace()
      payload.value = res.payload
      revision.value = res.revision
      updatedAt.value = res.updatedAt
      syncStatus.value = 'synced'
      lastError.value = ''
      persistLocal()
      ensureActiveGroupValid()
      if (!silent) {
        useUiStore().notify('已从云端拉取最新数据', 'success')
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return
      }
      if (!silent) {
        useUiStore().notify(err instanceof Error ? err.message : '拉取云端数据失败', 'error')
      }
    }
  }

  async function pushNow(options?: { force?: boolean; backupLabel?: string; silent?: boolean }) {
    const auth = useAuthStore()
    if (!auth.canEdit) return

    if (pushTimer !== null) {
      window.clearTimeout(pushTimer)
      pushTimer = null
    }

    syncStatus.value = 'syncing'
    try {
      const res = await api.pushWorkspace({
        baseRevision: revision.value,
        force: options?.force,
        backupLabel: options?.backupLabel,
        payload: payload.value,
      })
      revision.value = res.revision
      updatedAt.value = res.updatedAt
      syncStatus.value = 'synced'
      lastError.value = ''
      persistLocal()
      if (!options?.silent) {
        useUiStore().notify('已同步至 Cloudflare D1 云端', 'success')
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        syncStatus.value = 'conflict'
        lastError.value = err.message
        useUiStore().notify('云端已有更新版本，请在设置-备份与同步中处理冲突', 'error', 4200)
      } else {
        syncStatus.value = 'error'
        lastError.value = err instanceof Error ? err.message : '云同步失败'
        if (!options?.silent) {
          useUiStore().notify(lastError.value, 'error')
        }
      }
    }
  }

  function scheduleSync(backupLabel?: string) {
    persistLocal()
    const auth = useAuthStore()
    if (!auth.canEdit) return

    if (pushTimer !== null) {
      window.clearTimeout(pushTimer)
    }
    pushTimer = window.setTimeout(() => {
      void pushNow({ backupLabel, silent: true })
    }, 1000)
  }

  // ===== 分组操作 =====
  function addGroup(name: string, icon: string) {
    if (!requireEditable()) return
    const id = `group-${crypto.randomUUID().slice(0, 8)}`
    payload.value.groups.push({ id, name: name.trim() || '新分组', icon, items: [] })
    useUiStore().setActiveGroup(id)
    scheduleSync()
  }

  function updateGroup(groupId: string, patch: { name?: string; icon?: string }) {
    if (!requireEditable()) return
    const target = payload.value.groups.find((g) => g.id === groupId)
    if (!target) return
    if (patch.name !== undefined) target.name = patch.name.trim() || target.name
    if (patch.icon !== undefined) target.icon = patch.icon
    scheduleSync()
  }

  function deleteGroup(groupId: string) {
    if (!requireEditable()) return
    if (payload.value.groups.length <= 1) {
      useUiStore().notify('至少需要保留一个分组', 'error')
      return
    }
    payload.value.groups = payload.value.groups.filter((g) => g.id !== groupId)
    ensureActiveGroupValid()
    scheduleSync('删除分组前变更')
  }

  function reorderGroups(fromIndex: number, toIndex: number) {
    if (!requireEditable()) return
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return
    const list = payload.value.groups
    if (fromIndex >= list.length || toIndex >= list.length) return
    const [moved] = list.splice(fromIndex, 1)
    list.splice(toIndex, 0, moved)
    scheduleSync()
  }

  // ===== 网址图标与文件夹操作 =====
  function findGroup(groupId: string): NavGroup | undefined {
    return payload.value.groups.find((g) => g.id === groupId)
  }

  function addLink(groupId: string, linkData: Omit<LinkItem, 'id' | 'type'>, folderId?: string) {
    if (!requireEditable()) return
    const group = findGroup(groupId)
    if (!group) return

    const newLink: LinkItem = {
      ...linkData,
      id: `link-${crypto.randomUUID().slice(0, 8)}`,
      type: 'link',
    }

    if (folderId) {
      const folder = group.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
      if (folder) {
        folder.children.push(newLink)
        scheduleSync()
        return
      }
    }

    group.items.push(newLink)
    scheduleSync()
  }

  function updateLink(groupId: string, linkId: string, updated: LinkItem, folderId?: string) {
    if (!requireEditable()) return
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
    scheduleSync()
  }

  // 拖拽过程中实时重排（静默更新内存，松手时统一 commitSync）
  function reorderItemsLive(groupId: string, draggedId: string, targetId: string): boolean {
    if (draggedId === targetId) return false
    const group = findGroup(groupId)
    if (!group) return false
    const fromIdx = group.items.findIndex((i) => i.id === draggedId)
    const toIdx = group.items.findIndex((i) => i.id === targetId)
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return false
    const [moved] = group.items.splice(fromIdx, 1)
    group.items.splice(toIdx, 0, moved)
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
    if (!requireEditable()) return
    const group = findGroup(groupId)
    if (!group) return
    const idx = group.items.findIndex((i) => i.id === folderId)
    if (idx === -1) return
    const target = group.items[idx]
    if (target.type !== 'folder') return

    const released = target.children.map((c) => ({ ...c, size: '1x1' as GridSize }))
    group.items.splice(idx, 1, ...released)
    if (useUiStore().openFolderRef?.folderId === folderId) {
      useUiStore().closeFolder()
    }
    scheduleSync()
    useUiStore().notify(`已释放文件夹「${target.title}」`, 'success')
  }

  function commitDragSync() {
    scheduleSync()
  }

  function deleteItem(groupId: string, itemId: string, folderId?: string) {
    if (!requireEditable()) return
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
    scheduleSync()
  }

  function setItemSize(groupId: string, itemId: string, size: GridSize) {
    if (!requireEditable()) return
    const group = findGroup(groupId)
    if (!group) return
    const item = group.items.find((i) => i.id === itemId)
    if (!item) return
    if (item.type === 'folder') {
      item.size = size === '2x2' ? '2x2' : '1x1'
    } else if (item.type === 'widget') {
      if (!isSizeSupportedByWidget(item.widgetId, size)) return
      item.size = size
    } else {
      item.size = size
    }
    scheduleSync()
  }

  // ===== 小组件操作 =====
  function addWidget(
    groupId: string,
    widgetId: string,
    options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
  ): WidgetItem | null {
    if (!requireEditable()) return null
    const group = findGroup(groupId)
    if (!group) return null
    const widget = createWidgetItem(widgetId, options)
    if (!widget) {
      useUiStore().notify(`未找到小组件：${widgetId}`, 'error')
      return null
    }
    group.items.push(widget)
    scheduleSync()
    return widget
  }

  function updateWidgetConfig(groupId: string, itemId: string, config: Record<string, unknown>) {
    if (!requireEditable()) return
    const group = findGroup(groupId)
    const widget = group?.items.find((i): i is WidgetItem => i.id === itemId && i.type === 'widget')
    if (!widget) return
    widget.config = { ...config }
    scheduleSync()
  }

  function updateWidgetTitle(groupId: string, itemId: string, title: string) {
    if (!requireEditable()) return
    const group = findGroup(groupId)
    const widget = group?.items.find((i): i is WidgetItem => i.id === itemId && i.type === 'widget')
    if (!widget) return
    widget.title = title.trim().slice(0, 60) || widget.title
    scheduleSync()
  }

  function createFolder(groupId: string, title = '新文件夹', initialLinks: LinkItem[] = []) {
    if (!requireEditable()) return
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
    scheduleSync()
    return folder
  }

  function renameFolder(groupId: string, folderId: string, title: string) {
    if (!requireEditable()) return
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!folder) return
    folder.title = title.trim() || '文件夹'
    scheduleSync()
  }

  function moveItemToGroup(fromGroupId: string, itemId: string, toGroupId: string) {
    if (!requireEditable() || fromGroupId === toGroupId) return
    const fromGroup = findGroup(fromGroupId)
    const toGroup = findGroup(toGroupId)
    if (!fromGroup || !toGroup) return

    const idx = fromGroup.items.findIndex((i) => i.id === itemId)
    if (idx === -1) return
    const [item] = fromGroup.items.splice(idx, 1)
    toGroup.items.push(item)
    scheduleSync()
    useUiStore().notify(`已移动到「${toGroup.name}」`, 'success')
  }

  function reorderItems(groupId: string, draggedId: string, targetId: string) {
    if (!requireEditable() || draggedId === targetId) return
    const group = findGroup(groupId)
    if (!group) return

    const fromIdx = group.items.findIndex((i) => i.id === draggedId)
    const toIdx = group.items.findIndex((i) => i.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return

    const [moved] = group.items.splice(fromIdx, 1)
    group.items.splice(toIdx, 0, moved)
    scheduleSync()
  }

  /**
   * 拖入合并：
   * - 图标拖到文件夹上 -> 放入该文件夹（返回该文件夹）
   * - 图标拖到另一个图标中心 -> 自动合并创建新文件夹（返回新文件夹）
   */
  function mergeIntoFolder(groupId: string, draggedId: string, targetId: string, silent = false): FolderItem | null {
    if (!requireEditable() || draggedId === targetId) return null
    const group = findGroup(groupId)
    if (!group) return null

    const draggedIdx = group.items.findIndex((i) => i.id === draggedId)
    const targetIdx = group.items.findIndex((i) => i.id === targetId)
    if (draggedIdx === -1 || targetIdx === -1) return null

    const dragged = group.items[draggedIdx]
    const target = group.items[targetIdx]
    if (dragged.type !== 'link') return null

    if (target.type === 'folder') {
      group.items.splice(draggedIdx, 1)
      target.children.push({ ...dragged, size: '1x1' })
      scheduleSync()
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
      scheduleSync()
      if (!silent) useUiStore().notify('已合并为文件夹', 'success', 1400)
      return folder
    }
    return null
  }

  function extractFromFolder(groupId: string, folderId: string, linkId: string, silent = false): LinkItem | null {
    if (!requireEditable()) return null
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!group || !folder) return null

    const idx = folder.children.findIndex((c) => c.id === linkId)
    if (idx === -1) return null
    const [link] = folder.children.splice(idx, 1)
    group.items.push(link)
    normalizeFolderAfterRemoval(group, folderId)
    if (!silent) {
      scheduleSync()
      useUiStore().notify('已移出到桌面', 'success', 1400)
    }
    return link
  }

  function reorderFolderChildren(groupId: string, folderId: string, draggedId: string, targetId: string) {
    if (!requireEditable() || draggedId === targetId) return
    const group = findGroup(groupId)
    const folder = group?.items.find((i): i is FolderItem => i.id === folderId && i.type === 'folder')
    if (!folder) return

    const fromIdx = folder.children.findIndex((c) => c.id === draggedId)
    const toIdx = folder.children.findIndex((c) => c.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return

    const [moved] = folder.children.splice(fromIdx, 1)
    folder.children.splice(toIdx, 0, moved)
    scheduleSync()
  }

  // ===== 搜索引擎与设置 =====
  function selectSearchEngine(engineId: string) {
    payload.value.selectedEngineId = engineId
    persistLocal()
    if (useAuthStore().canEdit) scheduleSync()
  }

  function cycleSearchEngine() {
    const list = enabledEngines.value
    if (list.length <= 1) return
    const idx = list.findIndex((e) => e.id === currentEngine.value?.id)
    const next = list[(idx + 1) % list.length]
    selectSearchEngine(next.id)
  }

  function toggleSearchEngine(engineId: string) {
    if (!requireEditable()) return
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
    scheduleSync()
  }

  function addCustomSearchEngine(engine: Omit<SearchEngine, 'id'>) {
    if (!requireEditable()) return
    const id = `engine-${crypto.randomUUID().slice(0, 8)}`
    payload.value.searchEngines.push({ ...engine, id, enabled: true })
    payload.value.selectedEngineId = id
    scheduleSync()
  }

  function deleteSearchEngine(engineId: string) {
    if (!requireEditable()) return
    if (payload.value.searchEngines.length <= 1) return
    payload.value.searchEngines = payload.value.searchEngines.filter((e) => e.id !== engineId)
    if (payload.value.selectedEngineId === engineId) {
      payload.value.selectedEngineId = enabledEngines.value[0]?.id || payload.value.searchEngines[0].id
    }
    scheduleSync()
  }

  function updateSettings(mutator: (draft: Settings) => void, allowReadonlyPreview = false) {
    if (!allowReadonlyPreview && !requireEditable()) return
    mutator(payload.value.settings)
    if (useAuthStore().canEdit) {
      scheduleSync()
    } else {
      persistLocal()
    }
  }

  function toggleLayoutMode() {
    payload.value.settings.layoutMode =
      payload.value.settings.layoutMode === 'grid' ? 'minimal' : 'grid'
    if (useAuthStore().canEdit) {
      scheduleSync()
    } else {
      persistLocal()
    }
  }

  function importBookmarkGroups(
    importedGroups: Array<{ name: string; links: LinkItem[] }>,
    mode: 'new-groups' | 'folders-in-current',
  ) {
    if (!requireEditable()) return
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
    }

    scheduleSync('浏览器书签导入')
    ui.notify(`成功导入 ${importedGroups.reduce((sum, g) => sum + g.links.length, 0)} 条书签`, 'success')
  }

  function replacePayloadFromImport(raw: unknown) {
    if (!requireEditable()) return false
    const parsed = WorkspacePayloadSchema.safeParse(raw)
    if (!parsed.success) {
      useUiStore().notify('备份文件格式不合法，导入失败', 'error')
      return false
    }
    payload.value = parsed.data
    ensureActiveGroupValid()
    void pushNow({ backupLabel: '本地 JSON 导入', silent: false })
    return true
  }

  function applyRestoredWorkspace(res: { revision: number; updatedAt: number; payload: WorkspacePayload }) {
    payload.value = res.payload
    revision.value = res.revision
    updatedAt.value = res.updatedAt
    syncStatus.value = 'synced'
    persistLocal()
    ensureActiveGroupValid()
  }

  function resetSettingsOnly() {
    if (!requireEditable()) return
    payload.value.settings = structuredClone(DEFAULT_SETTINGS)
    scheduleSync('重置外观设置')
    useUiStore().notify('外观设置已恢复默认', 'success')
  }

  /**
   * 一键将当前工作区中的纯色文字图标与旧版外链图标统一升级为服务端托管图标（R2 + Edge 缓存）
   */
  function upgradeTextIconsToFavicon() {
    if (!requireEditable()) return

    let updatedCount = 0
    const upgradeLink = (link: LinkItem) => {
      if (link.icon.mode === 'upload') return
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

    if (updatedCount > 0) {
      scheduleSync('统一托管官网图标')
      useUiStore().notify(`已将 ${updatedCount} 个网址图标统一升级为云端托管`, 'success')
    } else {
      useUiStore().notify('所有网址图标均已统一托管，无需更新', 'info')
    }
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
    revision,
    updatedAt,
    syncStatus,
    lastError,
    groups,
    settings,
    searchEngines,
    enabledEngines,
    currentEngine,
    pullFromCloud,
    pushNow,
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
    importBookmarkGroups,
    replacePayloadFromImport,
    applyRestoredWorkspace,
    resetSettingsOnly,
    upgradeTextIconsToFavicon,
    getAllLinksFlat,
  }
})
