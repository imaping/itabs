import { useUiStore } from '@/stores/useUiStore'
import { defineWidget } from '../../types'
import AddEntryCard from './AddEntryCard.vue'

export interface AddEntryConfig extends Record<string, unknown> {
  defaultTab: 'widgets' | 'catalog' | 'custom'
}

export const addEntryWidget = defineWidget<AddEntryConfig>({
  id: 'system-add',
  name: '添加图标',
  description: '快速打开组件商店、网址精选与自定义图标面板（动作型组件示例）',
  category: 'system',
  kind: 'action',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#6366f1',
  supportedSizes: ['1x1'],
  defaultSize: '1x1',
  showInStore: false,
  createDefaultConfig: () => ({
    defaultTab: 'widgets',
  }),
  normalizeConfig: (raw) => {
    const tab = raw.defaultTab
    return {
      defaultTab: tab === 'catalog' || tab === 'custom' || tab === 'widgets' ? tab : 'widgets',
    }
  },
  cardComponent: AddEntryCard,
  onClick: (ctx) => {
    const ui = useUiStore()
    ui.openAddLinkModal(ctx.config.defaultTab)
    return true
  },
  getContextMenuItems: () => {
    const ui = useUiStore()
    return [
      {
        label: '打开组件商店',
        icon: 'Blocks',
        action: () => {
          ui.openAddLinkModal('widgets')
        },
      },
      {
        label: '自定义网址图标',
        icon: 'Plus',
        action: () => {
          ui.openAddLinkModal('custom')
        },
      },
    ]
  },
})
