<script setup lang="ts">
import { computed } from 'vue'
import type { FolderItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import SiteIcon from './SiteIcon.vue'

const props = defineProps<{
  item: FolderItem
  groupId: string
}>()

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const previewLinks = computed(() => props.item.children.slice(0, 9))

const rowGap = computed(() => Math.max(12, Math.round(iconCfg.value.gap * 0.85)))
const labelArea = computed(() => (iconCfg.value.showLabel ? 28 : 0))
const cellHeight = computed(() => iconCfg.value.size + labelArea.value)
const folder2x2Height = computed(() => cellHeight.value + rowGap.value + iconCfg.value.size)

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
        label: `切换规格：1×1 ${props.item.size === '1x1' ? '✓' : ''}`,
        icon: 'LayoutGrid',
        action: () => workspace.setItemSize(props.groupId, props.item.id, '1x1'),
      },
      {
        label: `切换规格：2×2 ${props.item.size === '2x2' ? '✓' : ''}`,
        icon: 'Square',
        action: () => workspace.setItemSize(props.groupId, props.item.id, '2x2'),
      },
      { label: '—', divider: true },
      {
        label: '重命名文件夹',
        icon: 'Pencil',
        action: () => {
          const next = window.prompt('请输入新的文件夹名称', props.item.title)
          if (next !== null) workspace.renameFolder(props.groupId, props.item.id, next)
        },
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
    @click="ui.openFolder(groupId, item)"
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
