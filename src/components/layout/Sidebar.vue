<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BookmarkPlus,
  Cloud,
  HardDrive,
  Image as ImageIcon,
  Plus,
  Search,
  Settings,
} from 'lucide-vue-next'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { isExtensionRuntime } from '@/utils/extension'
import { resolveGroupIcon } from '@/utils/icons'

const ui = useUiStore()
const workspace = useWorkspaceStore()
const drag = useDragStore()
const isExt = isExtensionRuntime()

const sidebarCfg = computed(() => workspace.settings.sidebar)
// 拖拽图标时强制展示侧边栏（即使开启了自动隐藏），保证能拖到其它分组
const autoHideClass = computed(() => {
  if (!sidebarCfg.value.autoHide || drag.isDragging) return ''
  return sidebarCfg.value.position === 'right'
    ? 'pointer-events-none translate-x-full opacity-0 group-hover/sidebar-wrap:pointer-events-auto group-hover/sidebar-wrap:translate-x-0 group-hover/sidebar-wrap:opacity-100'
    : 'pointer-events-none -translate-x-full opacity-0 group-hover/sidebar-wrap:pointer-events-auto group-hover/sidebar-wrap:translate-x-0 group-hover/sidebar-wrap:opacity-100'
})
const draggedIndex = ref<number | null>(null)
const dragOverIndex = ref<number | null>(null)

function selectGroup(groupId: string, targetIdx: number) {
  const curIdx = workspace.groups.findIndex((g) => g.id === ui.activeGroupId)
  ui.setActiveGroup(groupId, targetIdx >= curIdx ? 'down' : 'up')
}

function onGroupContextMenu(e: MouseEvent, groupId: string) {
  const group = workspace.groups.find((g) => g.id === groupId)
  if (!group) return

  ui.openContextMenu(e, [
    {
      label: '编辑分组',
      icon: 'Pencil',
      action: () => ui.openGroupModal(group),
    },
    {
      label: '删除分组',
      icon: 'Trash2',
      danger: true,
      disabled: workspace.groups.length <= 1,
      action: () => workspace.deleteGroup(groupId),
    },
  ])
}

function onGroupDragStart(index: number, e: DragEvent) {
  draggedIndex.value = index
  e.dataTransfer?.setData('text/plain', `group:${index}`)
}

function onGroupDragOver(index: number, e: DragEvent) {
  if (draggedIndex.value === null) return
  e.preventDefault()
  dragOverIndex.value = index
}

function onGroupDrop(index: number) {
  if (draggedIndex.value !== null && draggedIndex.value !== index) {
    workspace.reorderGroups(draggedIndex.value, index)
  }
  draggedIndex.value = null
  dragOverIndex.value = null
}

function onGroupDragEnd() {
  draggedIndex.value = null
  dragOverIndex.value = null
}

const syncDotColor = computed(() => {
  if (workspace.syncStatus === 'syncing') return 'bg-amber-400 animate-pulse'
  if (workspace.syncStatus === 'error') return 'bg-rose-500'
  return 'bg-emerald-400'
})

const storageTooltip = computed(() => {
  if (!workspace.isWebDavActive) {
    return '本地数据已自动保存（点击管理备份与 WebDAV 同步）'
  }
  if (workspace.syncStatus === 'syncing') return '正在同步至 WebDAV...'
  if (workspace.syncStatus === 'error') return `WebDAV 同步异常：${workspace.lastSyncError || '点击查看详情'}`
  if (workspace.webDavConfig.lastSyncAt) {
    return `WebDAV 已同步（${new Date(workspace.webDavConfig.lastSyncAt).toLocaleString('zh-CN', { hour12: false })}）`
  }
  return 'WebDAV 已启用（点击管理同步与备份）'
})
</script>

<template>
  <!-- 外层透明边缘感应热区：自动隐藏时仅保留 12px 完全透明触发带，侧边栏本体彻底移出屏幕无残留 -->
  <div
    class="group/sidebar-wrap fixed top-0 bottom-0"
    :class="[sidebarCfg.position === 'right' ? 'right-0' : 'left-0', drag.isDragging ? 'z-[60]' : 'z-30']"
    :style="{ width: sidebarCfg.autoHide ? '12px' : `${sidebarCfg.width}px` }"
  >
    <aside
      class="group/sidebar absolute top-0 bottom-0 flex flex-col items-center py-4 text-white/85 backdrop-blur-xl transition-all duration-300"
      :class="[
        sidebarCfg.position === 'right'
          ? 'right-0 border-l border-white/10'
          : 'left-0 border-r border-white/10',
        autoHideClass,
      ]"
      :style="{
        width: `${sidebarCfg.width}px`,
        backgroundColor: `rgba(15, 23, 42, ${sidebarCfg.opacity})`,
      }"
    >
    <!-- 顶部：本地存储 / WebDAV 同步状态快捷入口 -->
    <button
      type="button"
      class="relative mb-4 flex h-11 w-11 flex-col items-center justify-center rounded-2xl border border-white/12 bg-white/10 transition hover:bg-white/20"
      :title="storageTooltip"
      @click="ui.openSettings('sync')"
    >
      <Cloud v-if="workspace.isWebDavActive" class="h-4.5 w-4.5 text-sky-300" />
      <HardDrive v-else class="h-4.5 w-4.5 text-emerald-300" />
      <span
        class="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full ring-2 ring-slate-900/70"
        :class="syncDotColor"
      />
    </button>

    <!-- 中部：分组导航列表 -->
    <div class="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1.5 py-1">
      <button
        v-for="(group, index) in workspace.groups"
        :key="group.id"
        type="button"
        draggable="true"
        :data-group-drop-id="group.id"
        class="relative flex w-full min-w-[46px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition"
        :class="[
          ui.activeGroupId === group.id
            ? 'bg-white/22 text-white shadow-sm'
            : 'text-white/65 hover:bg-white/10 hover:text-white',
          dragOverIndex === index ? 'ring-2 ring-indigo-400' : '',
          drag.dropGroupId === group.id
            ? 'scale-110 bg-white/30 text-white shadow-lg ring-2 ring-[var(--accent-color)]'
            : '',
        ]"
        :title="
          drag.dropGroupId === group.id ? `松手移入「${group.name}」` : `${group.name} (Alt+${index + 1})`
        "
        @click="selectGroup(group.id, index)"
        @contextmenu="onGroupContextMenu($event, group.id)"
        @dragstart="onGroupDragStart(index, $event)"
        @dragover="onGroupDragOver(index, $event)"
        @drop="onGroupDrop(index)"
        @dragend="onGroupDragEnd"
      >
        <component :is="resolveGroupIcon(group.icon)" class="h-4.5 w-4.5 shrink-0" />
        <span class="max-w-full truncate text-[11px] leading-none">{{ group.name }}</span>
      </button>

      <button
        type="button"
        class="mt-1 flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-white/25 text-white/65 transition hover:border-white/50 hover:bg-white/10 hover:text-white"
        title="新建分组"
        @click="ui.openGroupModal()"
      >
        <Plus class="h-4 w-4" />
      </button>
    </div>

    <!-- 底部工具栏 -->
    <div class="mt-3 flex flex-col items-center gap-1.5 border-t border-white/10 pt-3">
      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/15 hover:text-white"
        title="全局快搜书签 (Ctrl+K)"
        @click="ui.showQuickSearch = true"
      >
        <Search class="h-4.5 w-4.5" />
      </button>

      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/15 hover:text-white"
        title="壁纸库 (Ctrl+G)"
        @click="ui.showWallpaperModal = true"
      >
        <ImageIcon class="h-4.5 w-4.5" />
      </button>

      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/15 hover:text-white"
        :title="isExt ? '导入浏览器书签' : '导入浏览器书签 HTML'"
        @click="ui.showBookmarkImportModal = true"
      >
        <BookmarkPlus class="h-4.5 w-4.5" />
      </button>

      <button
        type="button"
        class="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/15 hover:text-white"
        title="设置"
        @click="ui.openSettings('appearance')"
      >
        <Settings class="h-4.5 w-4.5" />
      </button>
    </div>
    </aside>
  </div>
</template>
