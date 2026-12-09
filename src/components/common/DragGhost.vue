<script setup lang="ts">
import { computed } from 'vue'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import { useDragStore } from '@/stores/useDragStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

const drag = useDragStore()
const workspace = useWorkspaceStore()

const iconCfg = computed(() => workspace.settings.icon)
const computedRadius = computed(() => (iconCfg.value.style === 'circle' ? 9999 : iconCfg.value.radius))

const ghostStyle = computed(() => {
  const s = drag.session
  if (!s) return {}
  return {
    transform: `translate3d(${s.ghostX}px, ${s.ghostY}px, 0) scale(1.06)`,
    width: `${s.width}px`,
  }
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

      <!-- 拖拽 2x2 大卡 -->
      <div
        v-else-if="drag.draggedLink"
        class="glass-tile flex w-full flex-col items-center justify-center gap-2 border border-white/30 bg-slate-900/72 p-4 text-center text-white shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
        :style="{
          height: `${iconCfg.size * 2 + 36}px`,
          borderRadius: `${Math.max(20, iconCfg.radius)}px`,
        }"
      >
        <SiteIcon
          :icon="drag.draggedLink.icon"
          :title="drag.draggedLink.title"
          :url="drag.draggedLink.url"
          :size-px="64"
          :radius-px="computedRadius"
        />
        <div class="truncate text-sm font-semibold">{{ drag.draggedLink.title }}</div>
      </div>

      <!-- 拖拽文件夹 -->
      <div
        v-else-if="drag.draggedFolder"
        class="glass-tile grid grid-cols-3 grid-rows-3 border border-white/35 bg-white/24 shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
        :style="{
          width: `${iconCfg.size}px`,
          height: `${iconCfg.size}px`,
          borderRadius: `${iconCfg.radius}px`,
          padding: '6px',
          gap: '4px',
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
    </div>
  </Teleport>
</template>
