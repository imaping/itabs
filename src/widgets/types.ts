import type { Component } from 'vue'
import type { GridSize, WidgetItem } from '@shared/schema'
import type { ContextMenuItem } from '@/stores/useUiStore'

export type WidgetCategory = 'efficiency' | 'life' | 'tools' | 'system'

export const WIDGET_CATEGORY_LABELS: Record<WidgetCategory, string> = {
  efficiency: '效率',
  life: '生活',
  tools: '工具',
  system: '系统',
}

export type WidgetModalSize = 'sm' | 'md' | 'lg' | 'xl'

export interface WidgetActionContext<TConfig extends Record<string, unknown> = Record<string, unknown>> {
  groupId: string
  item: WidgetItem
  config: TConfig
  canEdit: boolean
  openModal: () => void
  updateConfig: (patch: Partial<TConfig> | ((prev: TConfig) => TConfig)) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (widgetId: string, options?: { size?: GridSize; title?: string; config?: Record<string, unknown> }) => void
  notify: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
}

export interface WidgetCardProps<TConfig extends Record<string, unknown> = Record<string, unknown>> {
  item: WidgetItem
  size: GridSize
  config: TConfig
  canEdit: boolean
  preview?: boolean
  cardHeight: number
  cardRadius: number
  /**
   * 可选：卡片内直接写回配置（例如待办勾选、便签快速编辑、换一个推荐）。
   * 由 WidgetHost 注入；组件商店预览态下不提供，调用方需做可选判断。
   */
  updateConfig?: (
    patch: Partial<TConfig> | ((prev: TConfig) => TConfig),
  ) => void
  /** 可选：卡片内轻提示（成功/失败反馈） */
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  /** 可选：卡内快捷按钮直接打开详情弹窗 */
  openModal?: () => void
}

export interface WidgetModalProps<TConfig extends Record<string, unknown> = Record<string, unknown>> {
  groupId: string
  item: WidgetItem
  config: TConfig
  canEdit: boolean
  updateConfig: (patch: Partial<TConfig> | ((prev: TConfig) => TConfig)) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (widgetId: string, options?: { size?: GridSize; title?: string; config?: Record<string, unknown> }) => void
  close: () => void
}

export interface WidgetDefinition<TConfig extends Record<string, unknown> = Record<string, unknown>> {
  /** 全局唯一组件 ID（持久化存储在 WidgetItem.widgetId 中） */
  id: string
  /** 显示名称（用于组件商店与默认底部标签） */
  name: string
  /** 简短介绍 */
  description: string
  /** 分类 */
  category: WidgetCategory
  /**
   * 组件形态：
   * - widget: 功能/数据卡片组件（如日历、天气、倒数日）
   * - action: 轻量动作入口组件（如添加图标、快捷操作按钮）
   */
  kind?: 'widget' | 'action'
  /** 作者或来源（用于第三方扩展标识） */
  author?: string
  /** 版本号 */
  version?: string
  /** 强调主题色 */
  accentColor?: string
  /** 支持的桌面网格尺寸 */
  supportedSizes: readonly GridSize[]
  /** 添加到桌面时的默认尺寸 */
  defaultSize: GridSize
  /** 商店预览支持轮播的尺寸列表（默认使用 supportedSizes） */
  previewSizes?: readonly GridSize[]
  /** 默认配置工厂，每次实例化调用返回独立副本 */
  createDefaultConfig: () => TConfig
  /** 配置标准化函数，安全兼容历史数据或缺省字段 */
  normalizeConfig?: (raw: Record<string, unknown>) => TConfig
  /** 桌面卡片 Vue 组件 */
  cardComponent: Component
  /** 左键点击打开的详情/配置弹窗 Vue 组件 */
  modalComponent?: Component
  /** 弹窗宽度预设 */
  modalSize?: WidgetModalSize
  /**
   * 自定义左键点击钩子。
   * 返回 true 表示事件已被消费，不再自动弹出 modalComponent。
   */
  onClick?: (ctx: WidgetActionContext<TConfig>) => boolean | void
  /** 向桌面右键菜单顶部注入该组件专属菜单项 */
  getContextMenuItems?: (ctx: WidgetActionContext<TConfig>) => ContextMenuItem[]
  /** 是否在组件商店列表中展示（默认 true） */
  showInStore?: boolean
  /** 桌面底部是否展示标题文字（默认 true） */
  showLabel?: boolean
  /**
   * 卡片是否自带无外框底板（例如自定义透明或纯色图标）。
   * 实际视觉全权由 cardComponent 控制，宿主仅负责外框尺寸与圆角裁剪。
   */
  deletable?: boolean
}

export type AnyWidgetDefinition = WidgetDefinition<any>

/**
 * 类型安全的组件定义辅助函数，供内置组件及第三方扩展开发者使用
 */
export function defineWidget<TConfig extends Record<string, unknown>>(
  def: WidgetDefinition<TConfig>,
): WidgetDefinition<TConfig> {
  return def
}
