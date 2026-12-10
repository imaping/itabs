<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { isAddIconItem } from '@shared/builtinLinks'
import {
  computeGridMetrics,
  computeGridPlacements,
  getGridSpanClass,
  getItemSpan,
  getTileVisualHeight,
  getTileVisualRadius,
  getTileVisualWidth,
  resolveGridColumnCount,
  resolveGridLayoutMode,
} from '@shared/grid'
import type { GridPlacement } from '@shared/grid'
import type { GridItem } from '@shared/schema'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import WidgetHost from '@/widgets/WidgetHost.vue'
import FolderTile from './FolderTile.vue'
import LinkTile from './LinkTile.vue'

const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const gridRef = ref<HTMLElement | null>(null)
const { width: gridWidth } = useElementSize(gridRef)

const activeGroup = computed(() => {
  return workspace.groups.find((g) => g.id === ui.activeGroupId) || workspace.groups[0]
})

const iconCfg = computed(() => workspace.settings.icon)
const metrics = computed(() => computeGridMetrics(iconCfg.value))
const layoutMode = computed(() => resolveGridLayoutMode(iconCfg.value))
const isFreeLayout = computed(() => layoutMode.value === 'sparse')
const columnCount = computed(() => resolveGridColumnCount(iconCfg.value, gridWidth.value))

const gridStyle = computed(() => ({
  maxWidth: `${iconCfg.value.maxWidth}px`,
  columnGap: `${metrics.value.gapX}px`,
  rowGap: `${metrics.value.gapY}px`,
  gridTemplateColumns: `repeat(auto-fit, ${metrics.value.cellWidth}px)`,
  gridAutoRows: `${metrics.value.cellHeight}px`,
  justifyContent: 'center',
}))

// 自由布局的落位表：优先使用已保存坐标，重叠/越界时自动回退到首个空位
const placements = computed(() => {
  if (!isFreeLayout.value) return new Map<string, GridPlacement>()
  const items = activeGroup.value?.items ?? []
  return computeGridPlacements(items, columnCount.value, layoutMode.value)
})

// 将实际算出的坐标回写配置（新增图标、修改尺寸、切换自由布局后不会互相叠压）
watch(
  [placements, isFreeLayout, () => activeGroup.value?.id],
  () => {
    const group = activeGroup.value
    // 首帧尚未测出网格宽度时不写入，避免按“单列”坐标落盘
    if (!group || !isFreeLayout.value || gridWidth.value <= 0) return
    workspace.syncItemPositions(
      group.id,
      Array.from(placements.value.entries()).map(([id, cell]) => ({ id, x: cell.x, y: cell.y })),
    )
  },
  { flush: 'post' },
)

// 与 go.itab.link 一致：列数发生变化时按数组顺序重新紧凑落位，避免坐标越界或重叠
let lastColumnCount = 0
watch(columnCount, (next) => {
  const group = activeGroup.value
  if (next <= 0 || gridWidth.value <= 0) return
  const prev = lastColumnCount
  lastColumnCount = next
  if (!group || !isFreeLayout.value || prev === 0 || prev === next) return
  const packed = computeGridPlacements(group.items, next, 'dense')
  workspace.syncItemPositions(
    group.id,
    Array.from(packed.entries()).map(([id, cell]) => ({ id, x: cell.x, y: cell.y })),
  )
})

const transitionName = computed(() =>
  ui.groupSlideDirection === 'up' ? 'group-slide-up' : 'group-slide-down',
)

function getSpanClass(item: GridItem): string {
  return getGridSpanClass(item.size)
}

function getPlacementStyle(item: GridItem) {
  if (!isFreeLayout.value) return {}
  const cell = placements.value.get(item.id)
  if (!cell) return {}
  const span = getItemSpan(item.size)
  return {
    gridColumn: `${cell.x + 1} / span ${span.cols}`,
    gridRow: `${cell.y + 1} / span ${span.rows}`,
  }
}

function getPlaceholderStyle(item: GridItem) {
  return {
    width: getTileVisualWidth(item.size, metrics.value),
    height: `${getTileVisualHeight(item.size, metrics.value)}px`,
    borderRadius: `${getTileVisualRadius(item.size, metrics.value)}px`,
  }
}

function onTilePointerDown(item: GridItem, e: PointerEvent) {
  if (!activeGroup.value) return
  if (isAddIconItem(item)) return
  if ((e.target as HTMLElement | null)?.closest('[data-delete-badge="true"]')) return
  drag.startPointerDown(e, {
    source: 'desktop',
    groupId: activeGroup.value.id,
    item,
    anchorEl: e.currentTarget as HTMLElement,
  })
}

function onDeleteInEditMode(itemId: string) {
  if (!activeGroup.value) return
  workspace.deleteItem(activeGroup.value.id, itemId)
}
</script>

<template>
  <Transition :name="transitionName" mode="out-in">
    <div v-if="activeGroup" :key="activeGroup.id" ref="gridRef" class="w-full">
      <TransitionGroup
        tag="section"
        name="grid-move"
        class="mx-auto grid w-full pt-[2vh] pb-[120px]"
        :class="isFreeLayout ? 'grid-flow-row' : 'grid-flow-dense'"
        :style="gridStyle"
        data-drag-grid="true"
        :data-drag-grid-group="activeGroup.id"
        :data-grid-mode="layoutMode"
        :data-grid-columns="columnCount"
        :data-grid-cell-w="metrics.cellWidth"
        :data-grid-cell-h="metrics.cellHeight"
        :data-grid-gap-x="metrics.gapX"
        :data-grid-gap-y="metrics.gapY"
      >
        <div
          v-for="(item, idx) in activeGroup.items"
          :key="item.id"
          data-drag-scope="desktop"
          :data-drag-item-id="item.id"
          :data-drag-item-type="item.type"
          :data-drag-locked="isAddIconItem(item) ? 'true' : undefined"
          class="relative rounded-2xl transition-all duration-200"
          :style="getPlacementStyle(item)"
          :class="[
            getSpanClass(item),
            isAddIconItem(item) ? 'hover:z-30' : '',
            drag.mergeTargetId === item.id ? 'will-folder-ring z-10' : '',
            ui.isEditHomeMode && drag.draggedItemId !== item.id
              ? idx % 2 === 0
                ? 'icon-swing'
                : 'icon-swing-alt'
              : '',
          ]"
          @pointerdown="onTilePointerDown(item, $event)"
          @click.stop
        >
          <!-- 拖拽原槽位半透明磨砂占位框（保持原组件挂载，避免松手重建图标） -->
          <div
            v-if="drag.draggedItemId === item.id && drag.session?.source === 'desktop'"
            class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-start"
          >
            <div
              class="border border-white/25 bg-white/15 backdrop-blur-md transition-all"
              :style="getPlaceholderStyle(item)"
            />
          </div>

          <!-- 正常渲染（被拖拽时仅隐藏视觉，保持 DOM 与 <img> 实例复用） -->
          <div
            class="h-full w-full"
            :class="
              drag.draggedItemId === item.id && drag.session?.source === 'desktop'
                ? 'pointer-events-none invisible'
                : ''
            "
          >
            <LinkTile v-if="item.type === 'link'" :item="item" :group-id="activeGroup.id" />
            <FolderTile v-else-if="item.type === 'folder'" :item="item" :group-id="activeGroup.id" />
            <WidgetHost v-else-if="item.type === 'widget'" :item="item" :group-id="activeGroup.id" />

            <!-- 悬停合并文件夹可视化提示胶囊 -->
            <div
              v-if="drag.mergeTargetId === item.id"
              class="pointer-events-none absolute -top-7 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white shadow-lg"
              style="background: var(--accent-color)"
            >
              {{ drag.mergeTargetType === 'folder' ? '松手移入文件夹' : '松手合并文件夹' }}
            </div>

            <!-- 编辑主页模式右上角圆形删除角标 -->
            <button
              v-if="ui.isEditHomeMode"
              type="button"
              data-delete-badge="true"
              aria-label="删除项目"
              class="absolute -top-2 -right-2 z-20 flex h-5.5 w-5.5 items-center justify-center rounded-full border border-white/30 bg-slate-900/75 text-white shadow-md backdrop-blur-md transition hover:scale-110 hover:bg-rose-500"
              @click.stop="onDeleteInEditMode(item.id)"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </Transition>
</template>
