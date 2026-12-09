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
  showInStore: true,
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
    if (!ctx.canEdit) {
      ui.notify('当前为只读浏览模式，请先输入管理密码解锁编辑', 'info')
      ui.showAuthModal = true
      return true
    }
    ui.openAddLinkModal(ctx.config.defaultTab)
    return true
  },
  getContextMenuItems: (ctx) => {
    const ui = useUiStore()
    return [
      {
        label: '打开组件商店',
        icon: 'Blocks',
        action: () => {
          if (!ctx.canEdit) {
            ui.showAuthModal = true
            return
          }
          ui.openAddLinkModal('widgets')
        },
      },
      {
        label: '自定义网址图标',
        icon: 'Plus',
        action: () => {
          if (!ctx.canEdit) {
            ui.showAuthModal = true
            return
          }
          ui.openAddLinkModal('custom')
        },
      },
    ]
  },
})
