<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import {
  computeGridMetrics,
  getTileVisualHeight,
  getTileVisualRadius,
  getTileVisualWidth,
  GRID_SIZE_META,
} from '@shared/grid'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { getWidget, resolveWidgetConfig } from './registry'
import type { WidgetActionContext } from './types'

const props = defineProps<{
  item: WidgetItem
  groupId: string
}>()

const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const metrics = computed(() => computeGridMetrics(iconCfg.value))
const definition = computed(() => getWidget(props.item.widgetId))

const resolvedConfig = computed<Record<string, unknown>>(() => {
  if (!definition.value) return props.item.config || {}
  return resolveWidgetConfig(definition.value, props.item.config)
})

const cardHeight = computed(() => getTileVisualHeight(props.item.size, metrics.value))
const cardWidth = computed(() => getTileVisualWidth(props.item.size, metrics.value))
const cardRadius = computed(() => getTileVisualRadius(props.item.size, metrics.value))

const displayLabel = computed(() => {
  return props.item.title || definition.value?.name || props.item.widgetId
})

const shouldShowLabel = computed(() => {
  if (!iconCfg.value.showLabel) return false
  return definition.value?.showLabel !== false
})

function createActionContext(): WidgetActionContext<Record<string, unknown>> {
  return {
    groupId: props.groupId,
    item: props.item,
    config: resolvedConfig.value,
    canEdit: true,
    openModal: () => {
      if (definition.value?.modalComponent) {
        ui.openWidgetModal(props.groupId, props.item.id)
      }
    },
    updateConfig: (patch) => {
      const next =
        typeof patch === 'function'
          ? patch(resolvedConfig.value)
          : { ...resolvedConfig.value, ...patch }
      workspace.updateWidgetConfig(props.groupId, props.item.id, next)
    },
    updateTitle: (title) => {
      workspace.updateWidgetTitle(props.groupId, props.item.id, title)
    },
    setSize: (size: GridSize) => {
      workspace.setItemSize(props.groupId, props.item.id, size)
    },
    addWidgetToGroup: (widgetId, options) => {
      workspace.addWidget(props.groupId, widgetId, options)
    },
    notify: (text, type, duration) => {
      ui.notify(text, type, duration)
    },
  }
}

function handleClick() {
  if (drag.shouldSuppressClick()) return
  if (ui.isEditHomeMode) return
  const def = definition.value
  if (!def) return

  const ctx = createActionContext()
  const handled = def.onClick?.(ctx)
  if (handled === true) return

  if (def.modalComponent) {
    ui.openWidgetModal(props.groupId, props.item.id)
  }
}

/**
 * 供卡片内部直接写回配置（勾选待办、编辑便签等），
 * 与右键菜单/弹窗共用同一条 workspace 提交链路。
 * 参数收成 unknown 后再子组件侧按自身的 TConfig 收窄，
 * 既能让每个卡片保留强类型签名，又避免模板绑定处的函数逆变不一致。
 */
function updateConfigFromCard(patch: unknown) {
  const current = resolvedConfig.value
  const next =
    typeof patch === 'function'
      ? (patch as (prev: Record<string, unknown>) => Record<string, unknown>)(current)
      : { ...current, ...(patch as Record<string, unknown>) }
  workspace.updateWidgetConfig(props.groupId, props.item.id, next)
}

function notifyFromCard(
  text: string,
  type: 'info' | 'success' | 'error' = 'info',
  duration?: number,
) {
  ui.notify(text, type, duration)
}

function openModalFromCard() {
  if (!definition.value?.modalComponent) return
  ui.openWidgetModal(props.groupId, props.item.id)
}

function onContextMenu(e: MouseEvent) {
  const def = definition.value
  const items: ContextMenuItem[] = []

  if (def) {
    const ctx = createActionContext()
    const customItems = def.getContextMenuItems?.(ctx) ?? []
    if (customItems.length > 0) {
      items.push(...customItems)
    } else if (def.modalComponent) {
      items.push({
        label: `打开${def.name}`,
        icon: 'Maximize2',
        action: () => ui.openWidgetModal(props.groupId, props.item.id),
      })
    }
  }

  const supportedSizes = def?.supportedSizes ?? (['1x1', '2x1', '1x2', '2x2', '4x2'] as const)
  if (supportedSizes.length > 1) {
    if (items.length > 0) items.push({ label: '—', divider: true })
    items.push({
      label: '布局尺寸',
      layoutRow: {
        active: props.item.size,
        options: supportedSizes.map((size) => ({
          size,
          label: GRID_SIZE_META[size].shortLabel,
          action: () => workspace.setItemSize(props.groupId, props.item.id, size),
        })),
      },
    })
  }

  const otherGroups = workspace.groups.filter((g) => g.id !== props.groupId)
  if (otherGroups.length > 0) {
    if (items.length > 0) items.push({ label: '—', divider: true })
    for (const g of otherGroups.slice(0, 4)) {
      items.push({
        label: `移到「${g.name}」`,
        icon: 'ArrowRightLeft',
        action: () => workspace.moveItemToGroup(props.groupId, props.item.id, g.id),
      })
    }
  }

  if (items.length > 0) items.push({ label: '—', divider: true })

  items.push({
    label: ui.isEditHomeMode ? '退出编辑主页' : '编辑主页',
    icon: 'SlidersHorizontal',
    action: () => (ui.isEditHomeMode ? ui.exitEditHomeMode() : ui.enterEditHomeMode()),
  })

  if (def?.deletable !== false) {
    items.push({
      label: '删除组件',
      icon: 'Trash2',
      danger: true,
      action: () => workspace.deleteItem(props.groupId, props.item.id),
    })
  }

  if (items.length > 0) {
    ui.openContextMenu(e, items)
  }
}
</script>

<template>
  <div
    class="group relative flex h-full w-full cursor-pointer items-center justify-center text-left transition outline-none select-none"
    :style="{ opacity: iconCfg.opacity }"
    role="button"
    tabindex="0"
    :aria-label="displayLabel"
    @click="handleClick"
    @keydown.enter.prevent="handleClick"
    @contextmenu="onContextMenu"
  >
    <!-- 小组件主体容器：严格对齐网格视觉高度与圆角 -->
    <div
      class="relative overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.24)] transition-transform duration-200 group-hover:-translate-y-0.5"
      :style="{
        width: cardWidth,
        height: `${cardHeight}px`,
        borderRadius: `${cardRadius}px`,
      }"
    >
      <component
        :is="definition.cardComponent"
        v-if="definition"
        :item="item"
        :size="item.size"
        :config="resolvedConfig"
        :can-edit="true"
        :card-height="cardHeight"
        :card-radius="cardRadius"
        :update-config="updateConfigFromCard"
        :notify="notifyFromCard"
        :open-modal="openModalFromCard"
      />

      <!-- 未知或未安装组件降级兜底卡片 -->
      <div
        v-else
        class="glass-tile flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-[inherit] border border-white/20 bg-slate-900/55 p-3 text-center text-white/80"
      >
        <AlertTriangle class="h-5 w-5 text-amber-400" />
        <span class="truncate text-xs font-medium">未注册组件</span>
        <span class="max-w-full truncate text-[10px] text-white/55">{{ item.widgetId }}</span>
      </div>
    </div>

    <!-- 底部标题标签（对齐 go.itab.link 绝对定位借宽悬浮） -->
    <span
      v-if="shouldShowLabel"
      class="app-item-label pointer-events-none px-0.5 font-normal text-white"
      :style="{
        width: `calc(100% + ${metrics.gapX}px)`,
        fontSize: `${iconCfg.labelSize}px`,
      }"
    >
      {{ displayLabel }}
    </span>
  </div>
</template>
