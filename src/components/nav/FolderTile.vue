<script setup lang="ts">
import { computed } from 'vue'
import type { FolderItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import SiteIcon from './SiteIcon.vue'

const props = defineProps<{
  item: FolderItem
  groupId: string
}>()

const auth = useAuthStore()
const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const previewLinks = computed(() => props.item.children.slice(0, 9))

const rowGap = computed(() => Math.max(12, Math.round(iconCfg.value.gap * 0.85)))
const labelArea = computed(() => (iconCfg.value.showLabel ? 28 : 0))
const cellHeight = computed(() => iconCfg.value.size + labelArea.value)
const folder2x2Height = computed(() => cellHeight.value + rowGap.value + iconCfg.value.size)

function handleOpen() {
  if (drag.shouldSuppressClick()) return
  if (ui.isEditHomeMode) return
  ui.openFolder(props.groupId, props.item)
}

function onContextMenu(e: MouseEvent) {
  const menu: ContextMenuItem[] = [
    {
      label: '打开文件夹',
      icon: 'FolderOpen',
      action: () => ui.openFolder(props.groupId, props.item),
    },
  ]

  if (auth.canEdit) {
    menu.push(
      { label: '—', divider: true },
      {
        label: '布局尺寸',
        layoutRow: {
          active: props.item.size,
          options: [
            { size: '1x1', label: '1×1', action: () => workspace.setItemSize(props.groupId, props.item.id, '1x1') },
            { size: '2x2', label: '2×2', action: () => workspace.setItemSize(props.groupId, props.item.id, '2x2') },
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
  }

  ui.openContextMenu(e, menu)
}
</script>

<template>
  <button
    type="button"
    class="group flex h-full w-full cursor-pointer flex-col items-center justify-start gap-2 rounded-2xl text-center transition"
    :style="{ opacity: iconCfg.opacity }"
    :title="`${item.title}（${item.children.length} 个网址）`"
    @click="handleOpen"
    @contextmenu="onContextMenu"
  >
    <div
      class="glass-tile grid grid-cols-3 grid-rows-3 border border-white/25 bg-white/18 shadow-[0_6px_18px_rgba(0,0,0,0.22),inset_0_1px_1px_rgba(255,255,255,0.28)] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105"
      :style="
        item.size === '2x2'
          ? {
              width: '100%',
              height: `${folder2x2Height}px`,
              borderRadius: `${Math.max(20, iconCfg.radius)}px`,
              padding: '12px',
              gap: '8px',
            }
          : {
              width: `${iconCfg.size}px`,
              height: `${iconCfg.size}px`,
              borderRadius: `${iconCfg.radius}px`,
              padding: '6px',
              gap: '4px',
            }
      "
    >
      <div
        v-for="child in previewLinks"
        :key="child.id"
        class="h-full w-full overflow-hidden rounded-[5px]"
      >
        <SiteIcon
          :icon="child.icon"
          :title="child.title"
          :url="child.url"
          :radius-px="item.size === '2x2' ? 10 : 5"
          :compact="item.size !== '2x2'"
        />
      </div>
    </div>

    <span
      v-if="iconCfg.showLabel"
      class="w-full truncate px-0.5 leading-5 font-medium text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]"
      :style="{ fontSize: `${iconCfg.labelSize}px` }"
    >
      {{ item.title }}
    </span>
  </button>
</template>
