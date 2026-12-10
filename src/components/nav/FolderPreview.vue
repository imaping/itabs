<script setup lang="ts">
import { computed } from 'vue'
import {
  getFolderPreviewLimit,
  getTilePixelWidth,
  getTileVisualHeight,
  getTileVisualRadius,
  isFolderDirectClickEnabled,
  type GridMetrics,
} from '@shared/grid'
import type { FolderItem, GridSize, LinkItem } from '@shared/schema'
import SiteIcon from './SiteIcon.vue'

/**
 * 文件夹卡片预览（完整复刻 go.itab.link 的 IconFolder）：
 * - 1×1：2×2 四宫格，仅预览，点击整卡打开弹窗
 * - 2×1：横向三格；1×2：纵向三格，点击子图标直达，点击边距/空位打开弹窗
 * - 2×2：前 3 个大图标可直点 + 右下角 2×2 迷你组（第 4~7 个，pointer-events: none，点击打开弹窗）
 * - 4×2：4×2 八格（rowGap=0 + 单元格 6px 内边距），点击子图标直达，点击边距/间隙/空位打开弹窗
 */
const props = withDefaults(
  defineProps<{
    folder: FolderItem
    size: GridSize
    metrics: GridMetrics
    /** 是否允许子图标直接点击（桌面大文件夹开启，编辑主页/拖拽态关闭） */
    interactive?: boolean
  }>(),
  { interactive: true },
)

const emit = defineEmits<{ (e: 'open-child', link: LinkItem): void }>()

const previews = computed(() => props.folder.children.slice(0, getFolderPreviewLimit(props.size)))
const bigPreviews = computed(() => (props.size === '2x2' ? previews.value.slice(0, 3) : previews.value))
const miniPreviews = computed(() => (props.size === '2x2' ? previews.value.slice(3) : []))

const iconSize = computed(() => props.metrics.iconSize)
const clickable = computed(() => props.interactive && isFolderDirectClickEnabled(props.size))

// 对齐 go.itab.link：1x1 为 iconSize/10，其余大尺寸为 iconSize/7
const paddingPx = computed(() =>
  props.size === '1x1' ? iconSize.value / 10 : iconSize.value / 7,
)

// 对齐 go.itab.link（基准 font-size: 12px）：1x1=0.3em, 2x2=0.35em, 2x1/1x2=0.4em, 4x2=0.5em
const cellPaddingPx = computed(() => {
  switch (props.size) {
    case '1x1':
      return 3.6
    case '2x2':
      return 4.2
    case '2x1':
    case '1x2':
      return 4.8
    case '4x2':
      return 6
    default:
      return 3.6
  }
})

// 对齐 go.itab.link .mini-group gap: 0.45em（12px 基准下为 5.4px）
const miniGapPx = 5.4

const innerBox = computed(() => {
  const cardW = getTilePixelWidth(props.size, props.metrics)
  const cardH = getTileVisualHeight(props.size, props.metrics)
  // 扣除双侧 padding 与 1px 边框，确保内容网格与子图标精确落在内容盒内
  const inset2 = paddingPx.value * 2 + 2
  return {
    width: Math.max(16, cardW - inset2),
    height: Math.max(16, cardH - inset2),
  }
})

/**
 * 计算各尺寸下子图标的精确正方形边长，避免 gapX !== gapY 或极端间距导致图标拉伸变形或溢出：
 * - 2x1 / 1x2：3 格均分长边，取短边与单格长边最小值减去 li 内边距
 * - 2x2：4 象限各占 1/2，取象限最小边减去 0.35em 内边距（右下迷你组同宽同高对齐）
 * - 4x2：沿用 go.itab.link 的 --folder-size 公式（使用纵向行距 gapY），rowGap 严格为 0，
 *   横向剩余空间均分给 columnGap，保证 4×2 正方形图标四周留白对称且绝不溢出裁切
 */
const layoutMetrics = computed(() => {
  const { width: innerW, height: innerH } = innerBox.value
  const liPad2 = cellPaddingPx.value * 2

  if (props.size === '4x2') {
    const icon = iconSize.value
    const preferred = (icon * 2 + props.metrics.gapY - icon / 5) / 2
    const cell = Math.max(16, Math.min(preferred, innerH / 2, innerW / 4))
    const colGap = Math.max(0, (innerW - cell * 4) / 3)
    const sectionSize = Math.max(8, cell - liPad2)
    return {
      gridStyle: {
        gridTemplateColumns: `repeat(4, ${cell}px)`,
        gridTemplateRows: `repeat(2, ${cell}px)`,
        columnGap: `${colGap}px`,
        rowGap: '0px',
        justifyContent: 'center',
        alignContent: 'center',
      },
      sectionSize,
    }
  }

  if (props.size === '2x1') {
    const sectionSize = Math.max(8, Math.min(innerW / 3 - liPad2, innerH - liPad2))
    return {
      gridStyle: {
        gridTemplateColumns: 'repeat(3, 1fr)',
        gridTemplateRows: '1fr',
        gap: '0px',
      },
      sectionSize,
    }
  }

  if (props.size === '1x2') {
    const sectionSize = Math.max(8, Math.min(innerW - liPad2, innerH / 3 - liPad2))
    return {
      gridStyle: {
        gridTemplateColumns: '1fr',
        gridTemplateRows: 'repeat(3, 1fr)',
        gap: '0px',
      },
      sectionSize,
    }
  }

  if (props.size === '2x2') {
    const sectionSize = Math.max(8, Math.min(innerW / 2, innerH / 2) - liPad2)
    return {
      gridStyle: {
        gridTemplateColumns: 'repeat(4, 1fr)',
        gridTemplateRows: 'repeat(4, 1fr)',
        gap: '0px',
      },
      sectionSize,
    }
  }

  // 1x1：2×2 四宫格
  const sectionSize = Math.max(6, Math.min(innerW / 2, innerH / 2) - liPad2)
  return {
    gridStyle: {
      gridTemplateColumns: 'repeat(2, 1fr)',
      gridTemplateRows: 'repeat(2, 1fr)',
      gap: '0px',
    },
    sectionSize,
  }
})

const cardRadius = computed(() =>
  props.size === '1x1' ? props.metrics.radius : getTileVisualRadius(props.size, props.metrics),
)

const cardStyle = computed(() => ({
  borderRadius: `${cardRadius.value}px`,
  padding: `${paddingPx.value}px`,
  ...layoutMetrics.value.gridStyle,
}))

const sectionRadius = computed(() => {
  const base = props.metrics.radius
  if (props.size === '1x1') return Math.max(3, Math.round(base / 4))
  if (props.size === '1x2' || props.size === '2x1') return Math.max(5, Math.round(base / 2))
  return Math.max(6, Math.round(base / 1.2))
})

const miniRadius = computed(() => Math.max(3, Math.round(props.metrics.radius / 2.5)))

const sectionBoxStyle = computed(() => ({
  width: `${layoutMetrics.value.sectionSize}px`,
  height: `${layoutMetrics.value.sectionSize}px`,
  borderRadius: `${sectionRadius.value}px`,
}))

const miniGroupStyle = computed(() => ({
  width: `${layoutMetrics.value.sectionSize}px`,
  height: `${layoutMetrics.value.sectionSize}px`,
  gap: `${miniGapPx}px`,
}))

const compactPreview = computed(() => props.size === '1x1')

function onChildClick(e: MouseEvent, link: LinkItem) {
  // 1×1 文件夹不拦截点击：交给外层打开文件夹弹窗
  if (!clickable.value) return
  e.stopPropagation()
  emit('open-child', link)
}

function onChildKeydown(e: KeyboardEvent, link: LinkItem) {
  if (!clickable.value) return
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  e.stopPropagation()
  emit('open-child', link)
}
</script>

<template>
  <div
    class="glass-tile grid h-full w-full overflow-hidden border border-white/25 bg-white/18 shadow-[0_6px_18px_rgba(0,0,0,0.22),inset_0_1px_1px_rgba(255,255,255,0.28)]"
    :class="!interactive ? 'pointer-events-none' : ''"
    :style="cardStyle"
    data-folder-preview="true"
  >
    <template v-if="size === '2x2'">
      <!-- 前 3 个大图标：外层承载内边距（点击留白可打开文件夹），仅内层 section 响应直达点击 -->
      <div
        v-for="child in bigPreviews"
        :key="child.id"
        class="col-span-2 row-span-2 flex min-h-0 min-w-0 items-center justify-center"
        :style="{ padding: `${cellPaddingPx}px` }"
      >
        <div
          class="shrink-0 overflow-hidden transition-transform duration-200"
          :class="clickable ? 'cursor-pointer hover:-translate-y-[3px]' : ''"
          :style="sectionBoxStyle"
          :role="clickable ? 'button' : undefined"
          :tabindex="clickable ? 0 : undefined"
          :title="child.title"
          @click="onChildClick($event, child)"
          @keydown="onChildKeydown($event, child)"
        >
          <SiteIcon
            :icon="child.icon"
            :title="child.title"
            :url="child.url"
            :radius-px="sectionRadius"
            flat
          />
        </div>
      </div>

      <!-- 第 4 象限 2×2 迷你组（第 4~7 个）：对齐 go.itab.link，不可直点，点击直接打开文件夹弹窗 -->
      <div
        v-if="miniPreviews.length > 0"
        class="pointer-events-none col-span-2 row-span-2 flex min-h-0 min-w-0 items-center justify-center"
        :style="{ padding: `${cellPaddingPx}px` }"
      >
        <div class="grid shrink-0 grid-cols-2 grid-rows-2" :style="miniGroupStyle">
          <div
            v-for="child in miniPreviews"
            :key="child.id"
            class="min-h-0 min-w-0 overflow-hidden"
            :style="{ borderRadius: `${miniRadius}px` }"
          >
            <SiteIcon
              :icon="child.icon"
              :title="child.title"
              :url="child.url"
              :radius-px="miniRadius"
              compact
              flat
            />
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div
        v-for="child in previews"
        :key="child.id"
        class="flex min-h-0 min-w-0 items-center justify-center"
        :style="{ padding: `${cellPaddingPx}px` }"
      >
        <div
          class="shrink-0 overflow-hidden transition-transform duration-200"
          :class="clickable ? 'cursor-pointer hover:-translate-y-[3px]' : ''"
          :style="sectionBoxStyle"
          :role="clickable ? 'button' : undefined"
          :tabindex="clickable ? 0 : undefined"
          :title="clickable ? child.title : undefined"
          @click="onChildClick($event, child)"
          @keydown="onChildKeydown($event, child)"
        >
          <SiteIcon
            :icon="child.icon"
            :title="child.title"
            :url="child.url"
            :radius-px="sectionRadius"
            :compact="compactPreview"
            flat
          />
        </div>
      </div>
    </template>
  </div>
</template>
