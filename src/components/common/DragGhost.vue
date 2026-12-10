<script setup lang="ts">
import { computed } from 'vue'
import {
  computeGridMetrics,
  getTilePixelWidth,
  getTileVisualHeight,
  getTileVisualRadius,
  getTileVisualWidth,
} from '@shared/grid'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import { useDragStore } from '@/stores/useDragStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { getWidget, resolveWidgetConfig } from '@/widgets/registry'

const drag = useDragStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const metrics = computed(() => computeGridMetrics(iconCfg.value))
const computedRadius = computed(() => (iconCfg.value.style === 'circle' ? 9999 : iconCfg.value.radius))

const ghostStyle = computed(() => {
  const s = drag.session
  if (!s) return {}
  return {
    transform: `translate3d(${s.ghostX}px, ${s.ghostY}px, 0) scale(1.04)`,
    width: `${s.width}px`,
  }
})

const draggedWidgetDef = computed(() => {
  if (!drag.draggedWidget) return undefined
  return getWidget(drag.draggedWidget.widgetId)
})

const ghostCardIconSize = computed(() => {
  const link = drag.draggedLink
  if (!link) return 28
  const target = Math.round(getTileVisualHeight(link.size, metrics.value) * 0.78)
  const maxWidth = getTilePixelWidth(link.size, metrics.value) - 16
  return Math.max(28, Math.min(target, Math.round(maxWidth)))
})

const draggedWidgetConfig = computed(() => {
  if (!drag.draggedWidget || !draggedWidgetDef.value) return {}
  return resolveWidgetConfig(draggedWidgetDef.value, drag.draggedWidget.config)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="drag.session"
      class="pointer-events-none fixed top-0 left-0 z-[3000] flex justify-center will-change-transform"
      :style="ghostStyle"
    >
      <!-- 拖拽 1x1 链接：仅展示实心纯图标（隐藏标题文字，对齐 go.itab.link） -->
      <div
        v-if="drag.draggedLink && (drag.draggedLink.size === '1x1' || drag.session.source === 'folder')"
        class="drop-shadow-[0_16px_28px_rgba(0,0,0,0.45)]"
      >
        <SiteIcon
          :icon="drag.draggedLink.icon"
          :title="drag.draggedLink.title"
          :url="drag.draggedLink.url"
          :size-px="drag.session.source === 'folder' ? 56 : iconCfg.size"
          :radius-px="computedRadius"
        />
      </div>

      <!-- 拖拽 2x1 横卡 -->
      <div
        v-else-if="drag.draggedLink && drag.draggedLink.size === '2x1'"
        class="glass-tile flex w-full items-center gap-3 border border-white/30 bg-slate-900/72 px-3.5 text-white shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
        :style="{
          height: `${iconCfg.size}px`,
          borderRadius: `${Math.max(16, iconCfg.radius)}px`,
        }"
      >
        <SiteIcon
          :icon="drag.draggedLink.icon"
          :title="drag.draggedLink.title"
          :url="drag.draggedLink.url"
          :size-px="Math.max(36, Math.round(iconCfg.size * 0.64))"
          :radius-px="Math.min(13, computedRadius)"
        />
        <div class="min-w-0 flex-1">
          <div class="truncate text-[13px] font-semibold text-white">{{ drag.draggedLink.title }}</div>
          <div class="mt-0.5 truncate text-[11px] text-white/65">{{ drag.draggedLink.description || drag.draggedLink.url }}</div>
        </div>
      </div>

      <!-- 拖拽大卡链接：对齐 go.itab.link —— 底色=图标底色，卡内无文案 -->
      <div
        v-else-if="drag.draggedLink"
        class="flex flex-col items-center justify-center overflow-hidden drop-shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
        :style="{
          width: getTileVisualWidth(drag.draggedLink.size, metrics),
          height: `${getTileVisualHeight(drag.draggedLink.size, metrics)}px`,
          borderRadius: `${getTileVisualRadius(drag.draggedLink.size, metrics)}px`,
          backgroundColor: drag.draggedLink.icon.bgColor?.trim() || '#ffffff',
        }"
      >
        <SiteIcon
          :icon="drag.draggedLink.icon"
          :title="drag.draggedLink.title"
          :url="drag.draggedLink.url"
          :size-px="ghostCardIconSize"
          :radius-px="computedRadius"
          flat
        />
      </div>

      <!-- 拖拽文件夹 -->
      <div
        v-else-if="drag.draggedFolder"
        class="glass-tile grid grid-cols-3 grid-rows-3 border border-white/35 bg-white/24 shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
        :style="{
          width: getTileVisualWidth(drag.draggedFolder.size, metrics),
          height: `${getTileVisualHeight(drag.draggedFolder.size, metrics)}px`,
          borderRadius: `${drag.draggedFolder.size === '2x2' ? Math.max(20, iconCfg.radius) : iconCfg.radius}px`,
          padding: drag.draggedFolder.size === '2x2' ? '12px' : '6px',
          gap: drag.draggedFolder.size === '2x2' ? '8px' : '4px',
        }"
      >
        <div
          v-for="child in drag.draggedFolder.children.slice(0, 9)"
          :key="child.id"
          class="h-full w-full overflow-hidden rounded-[5px]"
        >
          <SiteIcon
            :icon="child.icon"
            :title="child.title"
            :url="child.url"
            :radius-px="5"
            compact
          />
        </div>
      </div>

      <!-- 拖拽小组件：真实渲染对应卡片 -->
      <div
        v-else-if="drag.draggedWidget"
        class="overflow-hidden shadow-[0_20px_42px_rgba(0,0,0,0.5)]"
        :style="{
          width: getTileVisualWidth(drag.draggedWidget.size, metrics),
          height: `${getTileVisualHeight(drag.draggedWidget.size, metrics)}px`,
          borderRadius: `${getTileVisualRadius(drag.draggedWidget.size, metrics)}px`,
        }"
      >
        <component
          :is="draggedWidgetDef.cardComponent"
          v-if="draggedWidgetDef"
          :item="drag.draggedWidget"
          :size="drag.draggedWidget.size"
          :config="draggedWidgetConfig"
          :can-edit="false"
          preview
        />
        <div
          v-else
          class="glass-tile flex h-full w-full items-center justify-center border border-white/25 bg-slate-900/70 text-xs text-white"
        >
          {{ drag.draggedWidget.title || drag.draggedWidget.widgetId }}
        </div>
      </div>
    </div>
  </Teleport>
</template>
