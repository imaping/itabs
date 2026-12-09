import { registerWidgets } from './registry'
import { addEntryWidget } from './builtin/add-entry'
import { calendarWidget } from './builtin/calendar'
import { countdownWidget } from './builtin/countdown'
import { weatherWidget } from './builtin/weather'

let initialized = false

/**
 * 初始化注册所有内置小组件（幂等，可在 main.ts 启动时调用）
 */
export function registerBuiltinWidgets(): void {
  if (initialized) return
  initialized = true
  registerWidgets([weatherWidget, calendarWidget, countdownWidget, addEntryWidget])
}

// 统一对外暴露通用小组件扩展 SDK，方便第三方开发者或插件模块注册自定义小组件
export {
  defineWidget,
  WIDGET_CATEGORY_LABELS,
  type AnyWidgetDefinition,
  type WidgetActionContext,
  type WidgetCardProps,
  type WidgetCategory,
  type WidgetDefinition,
  type WidgetModalProps,
  type WidgetModalSize,
} from './types'
export {
  createWidgetItem,
  getWidget,
  isSizeSupportedByWidget,
  listWidgets,
  registerWidget,
  registerWidgets,
  resolveWidgetConfig,
  unregisterWidget,
} from './registry'
