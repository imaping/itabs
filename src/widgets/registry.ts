import { reactive } from 'vue'
import type { GridSize, WidgetItem } from '@shared/schema'
import type { AnyWidgetDefinition, WidgetCategory } from './types'

// 使用响应式数组/映射，支持应用运行期动态注册或卸载第三方扩展组件
const registryState = reactive<{
  map: Record<string, AnyWidgetDefinition>
  order: string[]
}>({
  map: {},
  order: [],
})

/**
 * 注册单个小组件（重复注册相同 id 会覆盖旧定义，便于热更新或用户覆写）
 */
export function registerWidget(def: AnyWidgetDefinition): void {
  if (!registryState.order.includes(def.id)) {
    registryState.order.push(def.id)
  }
  registryState.map[def.id] = def
}

/**
 * 批量注册小组件
 */
export function registerWidgets(defs: readonly AnyWidgetDefinition[]): void {
  for (const def of defs) {
    registerWidget(def)
  }
}

/**
 * 卸载已注册的小组件
 */
export function unregisterWidget(widgetId: string): void {
  delete registryState.map[widgetId]
  registryState.order = registryState.order.filter((id) => id !== widgetId)
}

/**
 * 按 ID 获取组件定义
 */
export function getWidget(widgetId: string): AnyWidgetDefinition | undefined {
  return registryState.map[widgetId]
}

/**
 * 列出所有已注册组件（可选过滤仅商店可见或指定分类）
 */
export function listWidgets(options?: {
  storeOnly?: boolean
  category?: WidgetCategory | 'all'
}): AnyWidgetDefinition[] {
  const storeOnly = options?.storeOnly ?? false
  const category = options?.category ?? 'all'

  const result: AnyWidgetDefinition[] = []
  for (const id of registryState.order) {
    const def = registryState.map[id]
    if (!def) continue
    if (storeOnly && def.showInStore === false) continue
    if (category !== 'all' && def.category !== category) continue
    result.push(def)
  }
  return result
}

/**
 * 将持久化 config 安全补全为当前组件所需的完整配置对象
 */
export function resolveWidgetConfig<TConfig extends Record<string, unknown>>(
  def: AnyWidgetDefinition,
  rawConfig?: Record<string, unknown>,
): TConfig {
  const source = rawConfig && typeof rawConfig === 'object' ? rawConfig : {}
  if (def.normalizeConfig) {
    return def.normalizeConfig(source) as TConfig
  }
  return {
    ...def.createDefaultConfig(),
    ...source,
  } as TConfig
}

/**
 * 依据组件定义生成标准化的 WidgetItem 实例数据
 */
export function createWidgetItem(
  widgetId: string,
  options?: {
    size?: GridSize
    title?: string
    config?: Record<string, unknown>
  },
): WidgetItem | null {
  const def = getWidget(widgetId)
  if (!def) return null

  const requestedSize = options?.size ?? def.defaultSize
  const safeSize = def.supportedSizes.includes(requestedSize) ? requestedSize : def.defaultSize
  const baseConfig = def.createDefaultConfig()
  const mergedConfig = options?.config ? { ...baseConfig, ...options.config } : baseConfig

  return {
    id: `widget-${widgetId}-${crypto.randomUUID().slice(0, 8)}`,
    type: 'widget',
    widgetId: def.id,
    title: options?.title ?? def.name,
    size: safeSize,
    config: def.normalizeConfig ? def.normalizeConfig(mergedConfig) : mergedConfig,
  }
}

/**
 * 判断某个尺寸是否受指定组件支持
 */
export function isSizeSupportedByWidget(widgetId: string, size: GridSize): boolean {
  const def = getWidget(widgetId)
  if (!def) return true
  return def.supportedSizes.includes(size)
}
