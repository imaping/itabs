import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { FolderItem, GridSize, LinkItem, NavGroup } from '@shared/schema'

export interface ContextMenuItem {
  label: string
  icon?: string
  shortcut?: string
  danger?: boolean
  divider?: boolean
  disabled?: boolean
  action?: () => void
  // 横向紧凑布局切换药丸（仿 go.itab.link）
  layoutRow?: {
    active: GridSize
    options: Array<{ size: GridSize; label: string; action: () => void }>
  }
  // 行内右侧快捷小图标按钮（如「更换壁纸」行右侧直接附带「下载壁纸」）
  inlineActions?: Array<{
    icon: string
    title: string
    action: () => void
  }>
}

export interface ToastMessage {
  id: number
  text: string
  type: 'info' | 'success' | 'error'
}

export type AddModalMode = 'widgets' | 'catalog' | 'custom' | 'edit'

export const useUiStore = defineStore('ui', () => {
  const activeGroupId = ref<string>(localStorage.getItem('itabs_active_group') || 'group-home')
  const groupSlideDirection = ref<'down' | 'up'>('down')
  const isEditHomeMode = ref(false)

  // 各类弹窗控制
  const showAddModal = ref(false)
  const addModalMode = ref<AddModalMode>('catalog')
  const editingLink = ref<{ groupId: string; folderId?: string; link: LinkItem } | null>(null)

  const openFolderRef = ref<{ groupId: string; folderId: string } | null>(null)
  const activeWidgetModal = ref<{ groupId: string; itemId: string } | null>(null)
  const showQuickSearch = ref(false)
  const showSettingsModal = ref(false)
  const settingsTab = ref<string>('appearance')
  const showWallpaperModal = ref(false)
  const showWallpaperAdjustBar = ref(false)
  const showAuthModal = ref(false)
  const showBookmarkImportModal = ref(false)

  // 分组新增/编辑弹窗
  const showGroupModal = ref(false)
  const editingGroup = ref<NavGroup | null>(null)

  // 全局右键菜单
  const contextMenu = ref<{
    visible: boolean
    x: number
    y: number
    items: ContextMenuItem[]
  }>({
    visible: false,
    x: 0,
    y: 0,
    items: [],
  })

  // Toast 通知队列
  const toasts = ref<ToastMessage[]>([])
  let toastSeed = 1

  function notify(text: string, type: ToastMessage['type'] = 'info', duration = 2600) {
    const id = toastSeed++
    toasts.value.push({ id, text, type })
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id)
    }, duration)
  }

  function setActiveGroup(groupId: string, direction?: 'down' | 'up') {
    if (direction) {
      groupSlideDirection.value = direction
    }
    activeGroupId.value = groupId
    localStorage.setItem('itabs_active_group', groupId)
  }

  function enterEditHomeMode() {
    isEditHomeMode.value = true
  }

  function exitEditHomeMode() {
    isEditHomeMode.value = false
  }

  function openAddLinkModal(mode: AddModalMode = 'catalog', targetFolderId?: string) {
    addModalMode.value = mode
    editingLink.value = targetFolderId
      ? {
          groupId: activeGroupId.value,
          folderId: targetFolderId,
          link: {
            id: '',
            type: 'link',
            title: '',
            url: '',
            size: '1x1',
            icon: { mode: 'favicon', bgColor: '#4f46e5', textColor: '#ffffff' },
          },
        }
      : null
    showAddModal.value = true
  }

  function openEditLinkModal(groupId: string, link: LinkItem, folderId?: string) {
    addModalMode.value = 'edit'
    editingLink.value = {
      groupId,
      folderId,
      link: JSON.parse(JSON.stringify(link)) as LinkItem,
    }
    showAddModal.value = true
  }

  function openFolder(groupId: string, folder: FolderItem) {
    openFolderRef.value = { groupId, folderId: folder.id }
  }

  function closeFolder() {
    openFolderRef.value = null
  }

  function openWidgetModal(groupId: string, itemId: string) {
    activeWidgetModal.value = { groupId, itemId }
  }

  function closeWidgetModal() {
    activeWidgetModal.value = null
  }

  function openGroupModal(group?: NavGroup) {
    editingGroup.value = group ? { ...group } : null
    showGroupModal.value = true
  }

  function openSettings(tab = 'appearance') {
    settingsTab.value = tab
    showSettingsModal.value = true
  }

  function openContextMenu(e: MouseEvent, items: ContextMenuItem[]) {
    e.preventDefault()
    e.stopPropagation()

    const menuWidth = 244
    const menuHeight = items.length * 36 + 16
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12)
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12)

    contextMenu.value = {
      visible: true,
      x: Math.max(8, x),
      y: Math.max(8, y),
      items,
    }
  }

  function closeContextMenu() {
    contextMenu.value.visible = false
  }

  // 打开任意主弹窗时自动收起底部壁纸调节条，防止浮层重叠
  watch(
    [
      showAddModal,
      openFolderRef,
      activeWidgetModal,
      showQuickSearch,
      showSettingsModal,
      showWallpaperModal,
      showAuthModal,
      showBookmarkImportModal,
      showGroupModal,
    ],
    (states) => {
      if (states.some(Boolean) && showWallpaperAdjustBar.value) {
        showWallpaperAdjustBar.value = false
      }
    },
  )

  function closeTopModal(): boolean {
    if (contextMenu.value.visible) {
      closeContextMenu()
      return true
    }
    if (isEditHomeMode.value) {
      exitEditHomeMode()
      return true
    }
    if (showQuickSearch.value) {
      showQuickSearch.value = false
      return true
    }
    if (showAddModal.value) {
      showAddModal.value = false
      return true
    }
    if (showGroupModal.value) {
      showGroupModal.value = false
      return true
    }
    if (showBookmarkImportModal.value) {
      showBookmarkImportModal.value = false
      return true
    }
    if (showAuthModal.value) {
      showAuthModal.value = false
      return true
    }
    if (showWallpaperModal.value) {
      showWallpaperModal.value = false
      return true
    }
    if (showSettingsModal.value) {
      showSettingsModal.value = false
      return true
    }
    if (openFolderRef.value) {
      closeFolder()
      return true
    }
    if (activeWidgetModal.value) {
      closeWidgetModal()
      return true
    }
    if (showWallpaperAdjustBar.value) {
      showWallpaperAdjustBar.value = false
      return true
    }
    return false
  }

  return {
    activeGroupId,
    groupSlideDirection,
    isEditHomeMode,
    showAddModal,
    addModalMode,
    editingLink,
    openFolderRef,
    activeWidgetModal,
    showQuickSearch,
    showSettingsModal,
    settingsTab,
    showWallpaperModal,
    showWallpaperAdjustBar,
    showAuthModal,
    showBookmarkImportModal,
    showGroupModal,
    editingGroup,
    contextMenu,
    toasts,
    notify,
    setActiveGroup,
    enterEditHomeMode,
    exitEditHomeMode,
    openAddLinkModal,
    openEditLinkModal,
    openFolder,
    closeFolder,
    openWidgetModal,
    closeWidgetModal,
    openGroupModal,
    openSettings,
    openContextMenu,
    closeContextMenu,
    closeTopModal,
  }
})
