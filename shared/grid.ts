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

// ===== 文件夹预览（对标 go.itab.link 的 IconFolder 组件） =====

/**
 * 各尺寸文件夹在桌面上预览的子图标数量（对齐 go.itab.link：1x1→4、横/竖卡→3、2x2→7、4x2→8）
 */
export const FOLDER_PREVIEW_LIMITS: Record<GridSize, number> = {
  '1x1': 4,
  '2x1': 3,
  '1x2': 3,
  '2x2': 7,
  '4x2': 8,
}

export function getFolderPreviewLimit(size: GridSize): number {
  return FOLDER_PREVIEW_LIMITS[size] ?? 4
}

/**
 * 超过 1×1 的文件夹支持直接点击卡内主图标跳转（对齐 go.itab.link 的 IconFolder）：
 * - 1×1：不支持直点，点击整卡打开文件夹弹窗
 * - 2×1 / 1×2：前 3 个图标可直点，点击边距/空位打开文件夹弹窗
 * - 2×2：仅前 3 个大图标可直点，右下角 2×2 迷你组（第 4~7 个）为 pointer-events: none，点击打开文件夹弹窗
 * - 4×2：8 个图标均可直点，点击边距/间隙/空位打开文件夹弹窗
 */
export function isFolderDirectClickEnabled(size: GridSize): boolean {
  return size !== '1x1'
}

// ===== 自由布局（对标 go.itab.link 的 dense / sparse 两套排布） =====

/**
 * - dense：自动整理，图标紧凑排列（CSS grid-flow: dense）
 * - sparse：自由布局，图标按自定义 x/y 坐标固定，允许留白
 */
export type GridLayoutMode = 'dense' | 'sparse'

export function resolveGridLayoutMode(iconCfg: Pick<Settings['icon'], 'autoSort'>): GridLayoutMode {
  return iconCfg.autoSort === false ? 'sparse' : 'dense'
}

export interface GridCellSpan {
  cols: number
  rows: number
}

export function getItemSpan(size: GridSize): GridCellSpan {
  const meta = GRID_SIZE_META[size] ?? { cols: 1, rows: 1 }
  return { cols: meta.cols, rows: meta.rows }
}

/**
 * 按可视宽度推导网格列数：n * cellWidth + (n - 1) * gapX <= availableWidth
 * 与 CSS `repeat(auto-fit, cellWidth)` 的轨道计算保持一致
 */
export function resolveGridColumnCount(
  iconCfg: Pick<Settings['icon'], 'maxWidth' | 'gapX' | 'gap' | 'size'>,
  availableWidth: number,
): number {
  const cellWidth = iconCfg.size
  const gapX = iconCfg.gapX ?? iconCfg.gap ?? 30
  const usable = Math.min(Math.max(availableWidth, cellWidth), iconCfg.maxWidth)
  const total = usable + gapX
  const stride = cellWidth + gapX
  return Math.max(1, Math.floor(total / stride))
}

export interface GridPlacement {
  x: number
  y: number
}

/** 网格占位表：用于自由布局的空位判定与首个可落位格查找 */
export class GridOccupancy {
  readonly columns: number
  private readonly cells = new Set<number>()
  private maxRow = 0

  constructor(columns: number) {
    this.columns = Math.max(1, Math.floor(columns) || 1)
  }

  private key(x: number, y: number): number {
    return y * this.columns + x
  }

  isFree(x: number, y: number, cols: number, rows: number): boolean {
    if (x < 0 || y < 0) return false
    if (x + cols > this.columns) return false
    for (let dy = 0; dy < rows; dy++) {
      for (let dx = 0; dx < cols; dx++) {
        if (this.cells.has(this.key(x + dx, y + dy))) return false
      }
    }
    return true
  }

  occupy(x: number, y: number, cols: number, rows: number) {
    for (let dy = 0; dy < rows; dy++) {
      for (let dx = 0; dx < cols; dx++) {
        this.cells.add(this.key(x + dx, y + dy))
      }
    }
    this.maxRow = Math.max(this.maxRow, y + rows)
  }

  /** 行优先查找首个能容纳指定跨度的空位 */
  findFit(cols: number, rows: number): GridPlacement {
    const spanCols = Math.min(this.columns, Math.max(1, cols))
    const spanRows = Math.max(1, rows)
    for (let y = 0; y <= this.maxRow; y++) {
      for (let x = 0; x + spanCols <= this.columns; x++) {
        if (this.isFree(x, y, spanCols, spanRows)) return { x, y }
      }
    }
    // 兜底：所有已占用行下方另起一行
    return { x: 0, y: this.maxRow }
  }
}

/**
 * 计算整组的网格落位：
 * - sparse 模式优先采用已保存的 pos（超出列数或与其它图标重叠时自动回退为首个空位）
 * - dense 模式完全按数组顺序紧凑排布，与 CSS grid-flow-dense 的表现一致
 */
export function computeGridPlacements(
  items: ReadonlyArray<{ id: string; size: GridSize; pos?: GridPlacement }>,
  columns: number,
  mode: GridLayoutMode,
): Map<string, GridPlacement> {
  const occupancy = new GridOccupancy(columns)
  const placements = new Map<string, GridPlacement>()
  const pending: Array<{ id: string; size: GridSize }> = []

  if (mode === 'sparse') {
    for (const item of items) {
      const span = getItemSpan(item.size)
      if (item.pos && occupancy.isFree(item.pos.x, item.pos.y, span.cols, span.rows)) {
        occupancy.occupy(item.pos.x, item.pos.y, span.cols, span.rows)
        placements.set(item.id, { x: item.pos.x, y: item.pos.y })
      } else {
        pending.push({ id: item.id, size: item.size })
      }
    }
  } else {
    for (const item of items) pending.push({ id: item.id, size: item.size })
  }

  for (const item of pending) {
    const span = getItemSpan(item.size)
    const cell = occupancy.findFit(span.cols, span.rows)
    occupancy.occupy(cell.x, cell.y, span.cols, span.rows)
    placements.set(item.id, cell)
  }

  return placements
}

/** 依据落位表重建占位表（拖拽时用于判断目标格是否空闲） */
export function buildOccupancy(
  items: ReadonlyArray<{ id: string; size: GridSize }>,
  placements: ReadonlyMap<string, GridPlacement>,
  columns: number,
): GridOccupancy {
  const occupancy = new GridOccupancy(columns)
  for (const item of items) {
    const cell = placements.get(item.id)
    if (!cell) continue
    const span = getItemSpan(item.size)
    occupancy.occupy(cell.x, cell.y, span.cols, span.rows)
  }
  return occupancy
}
