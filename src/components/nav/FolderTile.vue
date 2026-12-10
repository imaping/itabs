<script setup lang="ts">
import { computed } from 'vue'
import { computeGridMetrics } from '@shared/grid'
import type { FolderItem, LinkItem } from '@shared/schema'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { executeBuiltinAction } from '@/utils/builtinActions'
import { openExternalUrl } from '@/utils/extension'
import FolderPreview from './FolderPreview.vue'

const props = defineProps<{
  item: FolderItem
  groupId: string
}>()

const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const metrics = computed(() => computeGridMetrics(iconCfg.value))
// 1×1 文件夹仅有预览，点击整卡打开弹窗；更大尺寸可直接点击卡内图标跳转
const isCompactFolder = computed(() => props.item.size === '1x1')

function handleOpen() {
  if (drag.shouldSuppressClick()) return
  if (ui.isEditHomeMode) return
  ui.openFolder(props.groupId, props.item)
}

function onKeyboardOpen(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  handleOpen()
}

// 大文件夹内子图标直接打开（对齐 go.itab.link 的 IconFolder 交互）
function onOpenChild(link: LinkItem) {
  if (drag.shouldSuppressClick()) return
  if (ui.isEditHomeMode) return
  if (executeBuiltinAction(link.url, ui)) return
  const shouldNewTab = link.openInNewTab ?? iconCfg.value.openInNewTab
  openExternalUrl(link.url, shouldNewTab)
}

function onContextMenu(e: MouseEvent) {
  const menu: ContextMenuItem[] = [
    {
      label: '打开文件夹',
      icon: 'FolderOpen',
      action: () => ui.openFolder(props.groupId, props.item),
    },
  ]

  menu.push(
    { label: '—', divider: true },
    {
      label: '布局尺寸',
      layoutRow: {
        active: props.item.size,
        options: [
          { size: '1x1', label: '1×1', action: () => workspace.setItemSize(props.groupId, props.item.id, '1x1') },
          { size: '2x1', label: '2×1', action: () => workspace.setItemSize(props.groupId, props.item.id, '2x1') },
          { size: '1x2', label: '1×2', action: () => workspace.setItemSize(props.groupId, props.item.id, '1x2') },
          { size: '2x2', label: '2×2', action: () => workspace.setItemSize(props.groupId, props.item.id, '2x2') },
          { size: '4x2', label: '4×2', action: () => workspace.setItemSize(props.groupId, props.item.id, '4x2') },
        ],
      },
    },
    { label: '—', divider: true },
    {
      label: ui.isEditHomeMode ? '退出编辑主页' : '编辑主页',
      icon: 'SlidersHorizontal',
      action: () => (ui.isEditHomeMode ? ui.exitEditHomeMode() : ui.enterEditHomeMode()),
    },
    {
      label: '释放（拆散为独立图标）',
      icon: 'Ungroup',
      action: () => workspace.dissolveFolder(props.groupId, props.item.id),
    },
    {
      label: '删除文件夹',
      icon: 'Trash2',
      danger: true,
      action: () => workspace.deleteItem(props.groupId, props.item.id),
    },
  )

  ui.openContextMenu(e, menu)
}
</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="group relative flex h-full w-full cursor-pointer items-center justify-center text-center transition"
    :style="{ opacity: iconCfg.opacity }"
    :title="`${item.title}（${item.children.length} 个网址）`"
    @click="handleOpen"
    @keydown="onKeyboardOpen"
    @contextmenu="onContextMenu"
  >
    <FolderPreview
      :folder="item"
      :size="item.size"
      :metrics="metrics"
      :interactive="!ui.isEditHomeMode && !drag.isDragging"
      class="transition-transform duration-200"
      :class="isCompactFolder ? 'group-hover:-translate-y-0.5 group-hover:scale-105' : ''"
      @open-child="onOpenChild"
    />

    <span
      v-if="iconCfg.showLabel"
      class="app-item-label pointer-events-none px-0.5 font-normal text-white"
      :style="{
        width: `calc(100% + ${metrics.gapX}px)`,
        fontSize: `${iconCfg.labelSize}px`,
      }"
    >
      {{ item.title }}
    </span>
  </div>
</template>
