<script setup lang="ts">
import { computed, ref } from 'vue'
import { Blocks, Compass } from 'lucide-vue-next'
import { isAddIconUrl, isBuiltinShortcutUrl } from '@shared/builtinLinks'
import { computeGridMetrics, getTileVisualHeight, getTileVisualRadius, getTileVisualWidth } from '@shared/grid'
import type { LinkItem } from '@shared/schema'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { executeBuiltinAction } from '@/utils/builtinActions'
import { openExternalUrl } from '@/utils/extension'
import SiteIcon from './SiteIcon.vue'

const props = defineProps<{
  item: LinkItem
  groupId: string
  folderId?: string
}>()

const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const metrics = computed(() => computeGridMetrics(iconCfg.value))
const isAddIcon = computed(() => isAddIconUrl(props.item.url))
const isBuiltin = computed(() => isBuiltinShortcutUrl(props.item.url))
const addIconAnchorRef = ref<HTMLElement | null>(null)
const addPopoverSide = ref<'left' | 'right'>('right')

const showAddHoverMenu = computed(() => {
  return (
    isAddIcon.value &&
    !props.folderId &&
    props.item.size === '1x1' &&
    !drag.isDragging &&
    !ui.isEditHomeMode
  )
})

function updateAddPopoverSide() {
  if (!addIconAnchorRef.value) return
  const rect = addIconAnchorRef.value.getBoundingClientRect()
  addPopoverSide.value = rect.right + 148 > window.innerWidth ? 'left' : 'right'
}

const computedRadius = computed(() => {
  return iconCfg.value.style === 'circle' ? 9999 : iconCfg.value.radius
})

const cardVisualHeight = computed(() => getTileVisualHeight(props.item.size, metrics.value))
const cardVisualWidth = computed(() => getTileVisualWidth(props.item.size, metrics.value))
const cardVisualRadius = computed(() => getTileVisualRadius(props.item.size, metrics.value))

const hostLabel = computed(() => {
  if (isBuiltin.value) return '内置快捷入口'
  try {
    return new URL(props.item.url).hostname.replace(/^www\./, '')
  } catch {
    return props.item.url
  }
})

function openLink(forceNewTab = false) {
  if (drag.shouldSuppressClick()) return
  if (ui.isEditHomeMode && !props.folderId) return
  if (executeBuiltinAction(props.item.url, ui)) return
  const shouldNewTab = forceNewTab || (props.item.openInNewTab ?? iconCfg.value.openInNewTab)
  openExternalUrl(props.item.url, shouldNewTab)
}

function onContextMenu(e: MouseEvent) {
  // 对齐 go.itab.link：itab://add 右键穿透到桌面菜单
  if (isAddIcon.value && !props.folderId) {
    return
  }

  const items: ContextMenuItem[] = isBuiltin.value
    ? [
        {
          label: `打开${props.item.title}`,
          icon: 'ExternalLink',
          action: () => openLink(false),
        },
      ]
    : [
        {
          label: '在新标签页打开',
          icon: 'ExternalLink',
          action: () => openLink(true),
        },
        {
          label: '复制网址',
          icon: 'Copy',
          action: async () => {
            try {
              await navigator.clipboard.writeText(props.item.url)
              ui.notify('已复制链接', 'success')
            } catch {
              ui.notify(props.item.url, 'info')
            }
          },
        },
      ]

  if (!props.folderId) {
    items.push(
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
    )
  } else {
    items.push({
      label: '移出到桌面',
      icon: 'FolderOutput',
      action: () => workspace.extractFromFolder(props.groupId, props.folderId!, props.item.id),
    })
  }

  const otherGroups = workspace.groups.filter((g) => g.id !== props.groupId)
  if (!props.folderId && otherGroups.length > 0) {
    items.push({ label: '—', divider: true })
    for (const g of otherGroups.slice(0, 4)) {
      items.push({
        label: `移到「${g.name}」`,
        icon: 'ArrowRightLeft',
        action: () => workspace.moveItemToGroup(props.groupId, props.item.id, g.id),
      })
    }
  }

  items.push(
    { label: '—', divider: true },
    {
      label: '编辑图标',
      icon: 'Pencil',
      action: () => ui.openEditLinkModal(props.groupId, props.item, props.folderId),
    },
  )

  if (!props.folderId) {
    items.push({
      label: ui.isEditHomeMode ? '退出编辑主页' : '编辑主页',
      icon: 'SlidersHorizontal',
      action: () => (ui.isEditHomeMode ? ui.exitEditHomeMode() : ui.enterEditHomeMode()),
    })
  }

  items.push({
    label: '删除',
    icon: 'Trash2',
    danger: true,
    action: () => workspace.deleteItem(props.groupId, props.item.id, props.folderId),
  })

  ui.openContextMenu(e, items)
}
</script>

<template>
  <!-- 1x1 经典图标 -->
  <button
    v-if="item.size === '1x1' || folderId"
    type="button"
    :data-add-icon-id="isAddIcon && !folderId ? item.id : undefined"
    class="group relative flex h-full w-full cursor-pointer flex-col items-center text-center transition"
    :class="folderId ? 'justify-start gap-2 rounded-2xl' : 'justify-center'"
    :style="{ opacity: iconCfg.opacity }"
    :title="item.description ? `${item.title} - ${item.description}` : item.title"
    @mouseenter="showAddHoverMenu && updateAddPopoverSide()"
    @click="openLink()"
    @contextmenu="onContextMenu"
  >
    <div
      ref="addIconAnchorRef"
      class="relative transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105"
    >
      <SiteIcon
        :icon="item.icon"
        :title="item.title"
        :url="item.url"
        :size-px="folderId ? 56 : iconCfg.size"
        :radius-px="computedRadius"
      />

      <!-- 复刻 go.itab.link：itab://add 悬停侧边双快捷入口 -->
      <div
        v-if="showAddHoverMenu"
        class="pointer-events-none absolute top-1/2 z-40 -translate-y-1/2 opacity-0 transition-all duration-150 group-hover:pointer-events-auto group-hover:opacity-100"
        :class="addPopoverSide === 'right' ? 'left-full pl-2' : 'right-full pr-2'"
        @click.stop
      >
        <div class="glass-panel flex min-w-[116px] flex-col gap-1 rounded-2xl p-1.5 shadow-xl">
          <div
            role="button"
            tabindex="0"
            class="ui-btn-secondary flex items-center gap-2 whitespace-nowrap rounded-xl bg-transparent px-2.5 py-1.5 text-left text-xs font-medium"
            @click.stop="ui.openAddLinkModal('widgets')"
            @keydown.enter.stop.prevent="ui.openAddLinkModal('widgets')"
          >
            <Blocks class="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span>添加组件</span>
          </div>
          <div
            role="button"
            tabindex="0"
            class="ui-btn-secondary flex items-center gap-2 whitespace-nowrap rounded-xl bg-transparent px-2.5 py-1.5 text-left text-xs font-medium"
            @click.stop="ui.openAddLinkModal('catalog')"
            @keydown.enter.stop.prevent="ui.openAddLinkModal('catalog')"
          >
            <Compass class="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>添加图标</span>
          </div>
        </div>
      </div>
    </div>
    <span
      v-if="iconCfg.showLabel && folderId"
      class="ui-text w-full truncate px-0.5 leading-5 font-medium"
      :style="{ fontSize: `${iconCfg.labelSize}px` }"
    >
      {{ item.title }}
    </span>
    <span
      v-else-if="iconCfg.showLabel"
      class="app-item-label pointer-events-none px-0.5 font-normal text-white"
      :style="{
        width: `calc(100% + ${metrics.gapX}px)`,
        fontSize: `${iconCfg.labelSize}px`,
      }"
    >
      {{ item.title }}
    </span>
  </button>

  <!-- 2x1 横向信息卡片：高度严格对齐 1x1 图标框 -->
  <button
    v-else-if="item.size === '2x1'"
    type="button"
    class="group relative flex h-full w-full cursor-pointer items-center text-left transition"
    :style="{ opacity: iconCfg.opacity }"
    :title="item.url"
    @click="openLink()"
    @contextmenu="onContextMenu"
  >
    <div
      class="glass-tile flex h-full w-full items-center gap-3 border border-white/18 bg-slate-900/42 px-3.5 text-white shadow-[0_6px_20px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.12)] transition duration-200 group-hover:-translate-y-0.5 group-hover:border-white/32 group-hover:bg-slate-900/56"
      :style="{
        height: `${iconCfg.size}px`,
        borderRadius: `${Math.max(16, iconCfg.radius)}px`,
      }"
    >
      <SiteIcon
        :icon="item.icon"
        :title="item.title"
        :url="item.url"
        :size-px="Math.max(36, Math.round(iconCfg.size * 0.64))"
        :radius-px="Math.min(13, computedRadius)"
      />
      <div class="min-w-0 flex-1">
        <div class="truncate text-[13px] font-semibold leading-tight text-white">{{ item.title }}</div>
        <div class="mt-0.5 truncate text-[11px] leading-tight text-white/65">
          {{ item.description || hostLabel }}
        </div>
      </div>
    </div>
    <span
      v-if="iconCfg.showLabel"
      class="app-item-label pointer-events-none px-1 font-normal text-white"
      :style="{
        width: `calc(100% + ${metrics.gapX}px)`,
        fontSize: `${iconCfg.labelSize}px`,
      }"
    >
      {{ item.title }}
    </span>
  </button>

  <!-- 1x2 / 2x2 / 4x2 大图卡 -->
  <button
    v-else
    type="button"
    class="group relative flex h-full w-full cursor-pointer items-center justify-center text-center transition"
    :style="{ opacity: iconCfg.opacity }"
    :title="item.url"
    @click="openLink()"
    @contextmenu="onContextMenu"
  >
    <div
      class="glass-tile flex flex-col items-center justify-center gap-2 border border-white/18 bg-slate-900/42 text-white shadow-[0_8px_24px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.14)] transition duration-200 group-hover:-translate-y-0.5 group-hover:border-white/32 group-hover:bg-slate-900/56"
      :class="item.size === '1x2' ? 'px-1.5 py-3' : 'p-4'"
      :style="{
        width: cardVisualWidth,
        height: `${cardVisualHeight}px`,
        borderRadius: `${cardVisualRadius}px`,
      }"
    >
      <SiteIcon
        :icon="item.icon"
        :title="item.title"
        :url="item.url"
        :size-px="item.size === '1x2' ? Math.max(36, Math.round(iconCfg.size * 0.68)) : Math.min(72, Math.round(iconCfg.size * 1.05))"
        :radius-px="computedRadius"
      />
      <div class="w-full px-1">
        <div class="truncate font-semibold text-white" :class="item.size === '1x2' ? 'text-xs' : 'text-sm'">
          {{ item.title }}
        </div>
        <div
          v-if="item.size !== '1x2'"
          class="mt-0.5 line-clamp-2 text-xs text-white/65"
        >
          {{ item.description || hostLabel }}
        </div>
      </div>
    </div>
    <span
      v-if="iconCfg.showLabel"
      class="app-item-label pointer-events-none px-1 font-normal text-white"
      :style="{
        width: `calc(100% + ${metrics.gapX}px)`,
        fontSize: `${iconCfg.labelSize}px`,
      }"
    >
      {{ item.title }}
    </span>
  </button>
</template>
