import { defineWidget } from '../../types'
import NotesCard from './NotesCard.vue'
import NotesModal from './NotesModal.vue'
import { createDefaultNotesConfig, normalizeNotesConfig, type NotesWidgetConfig } from './notesUtils'

export const notesWidget = defineWidget<NotesWidgetConfig>({
  id: 'notes',
  name: '备忘录',
  description: '桌面便签墙：彩色便签、置顶排序、自动保存，随手记录灵感与清单',
  category: 'efficiency',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#f59e0b',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '1x2', '2x1', '1x1'],
  modalSize: 'xl',
  createDefaultConfig: () => createDefaultNotesConfig(),
  normalizeConfig: (raw) => normalizeNotesConfig(raw),
  cardComponent: NotesCard,
  modalComponent: NotesModal,
  getContextMenuItems: (ctx) => [
    {
      label: '打开备忘录',
      icon: 'StickyNote',
      action: () => ctx.openModal(),
    },
    {
      label: '切换卡片排序',
      icon: 'ArrowDownUp',
      action: () => {
        const current = (ctx.config as NotesWidgetConfig).cardOrder
        const next = current === 'pinned' ? 'latest' : 'pinned'
        ctx.updateConfig({ cardOrder: next } as Partial<NotesWidgetConfig>)
        ctx.notify(next === 'pinned' ? '已切换为置顶优先' : '已切换为最近编辑置顶', 'success', 1600)
      },
    },
  ],
})
