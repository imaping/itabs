import type { GridSize, Settings } from './schema'

export const ALL_GRID_SIZES: readonly GridSize[] = ['1x1', '2x1', '1x2', '2x2', '4x2'] as const

export const GRID_SIZE_META: Record<
  GridSize,
  { cols: number; rows: number; label: string; shortLabel: string; spanClass: string }
> = {
  '1x1': { cols: 1, rows: 1, label: '1×1 图标', shortLabel: '1×1', spanClass: 'col-span-1 row-span-1' },
  '2x1': { cols: 2, rows: 1, label: '2×1 横卡', shortLabel: '2×1', spanClass: 'col-span-2 row-span-1' },
  '1x2': { cols: 1, rows: 2, label: '1×2 竖卡', shortLabel: '1×2', spanClass: 'col-span-1 row-span-2' },
  '2x2': { cols: 2, rows: 2, label: '2×2 方卡', shortLabel: '2×2', spanClass: 'col-span-2 row-span-2' },
  '4x2': { cols: 4, rows: 2, label: '4×2 宽卡', shortLabel: '4×2', spanClass: 'col-span-4 row-span-2' },
}

export function getGridSpanClass(size: GridSize): string {
  return GRID_SIZE_META[size]?.spanClass ?? 'col-span-1 row-span-1'
}

export interface GridMetrics {
  iconSize: number
  gap: number
  gapX: number
  gapY: number
  rowGap: number
  cellWidth: number
  cellHeight: number
  radius: number
  isCircle: boolean
}

/**
 * 复刻 go.itab.link 网格度量模型：
 * - 单格轨道严格等于 iconSize × iconSize（不附加多余边距）
 * - gapX 控制列间距（左右），gapY 控制行间距（上下），标题绝对定位悬浮于图标底边下方
 */
export function computeGridMetrics(iconCfg: Settings['icon']): GridMetrics {
  const iconSize = iconCfg.size
  const gapX = iconCfg.gapX ?? iconCfg.gap ?? 30
  const gapY = iconCfg.gapY ?? iconCfg.gap ?? 30
  return {
    iconSize,
    gap: gapX,
    gapX,
    gapY,
    rowGap: gapY,
    cellWidth: iconSize,
    cellHeight: iconSize,
    radius: iconCfg.radius,
    isCircle: iconCfg.style === 'circle',
  }
}

/**
 * 计算卡片视觉主体高度（严格对齐 CSS Grid 跨行轨道高度：rows * iconSize + (rows - 1) * gapY）
 */
export function getTileVisualHeight(size: GridSize, metrics: GridMetrics): number {
  const { rows } = GRID_SIZE_META[size] ?? { rows: 1 }
  if (rows <= 1) return metrics.iconSize
  return metrics.iconSize * rows + metrics.gapY * (rows - 1)
}

/**
 * 计算卡片视觉主体宽度（1 列时对齐 1x1 图标宽度，跨列时撑满对应列宽）
 */
export function getTileVisualWidth(size: GridSize, metrics: GridMetrics): string {
  const { cols } = GRID_SIZE_META[size] ?? { cols: 1 }
  if (cols <= 1) return `${metrics.iconSize}px`
  return '100%'
}

/**
 * 计算卡片像素宽度数值（用于预览/拖拽残影）
 */
export function getTilePixelWidth(size: GridSize, metrics: GridMetrics): number {
  const { cols } = GRID_SIZE_META[size] ?? { cols: 1 }
  if (cols <= 1) return metrics.iconSize
  return metrics.iconSize * cols + metrics.gapX * (cols - 1)
}

/**
 * 计算卡片视觉圆角
 */
export function getTileVisualRadius(size: GridSize, metrics: GridMetrics): number {
  if (size === '1x1') {
    return metrics.isCircle ? 9999 : metrics.radius
  }
  if (size === '2x1' || size === '1x2') {
    return Math.max(16, metrics.radius)
  }
  return Math.max(20, metrics.radius)
}
