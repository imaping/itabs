import { defineWidget } from '../../types'
import TodoCard from './TodoCard.vue'
import TodoModal from './TodoModal.vue'
import {
  createDefaultTodoConfig,
  normalizeTodoConfig,
  TODO_SORT_LABELS,
  type TodoWidgetConfig,
} from './todoUtils'

export const todoWidget = defineWidget<TodoWidgetConfig>({
  id: 'todo',
  name: '待办事项',
  description: '桌面待办清单：分组管理、优先级、截止日提醒，卡片上直接勾选完成，让每一天更有条理',
  category: 'efficiency',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#6366f1',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'xl',
  createDefaultConfig: () => createDefaultTodoConfig(),
  normalizeConfig: (raw) => normalizeTodoConfig(raw),
  cardComponent: TodoCard,
  modalComponent: TodoModal,
  getContextMenuItems: (ctx) => [
    {
      label: '管理待办清单',
      icon: 'ListTodo',
      action: () => ctx.openModal(),
    },
    {
      label: `排序：${TODO_SORT_LABELS[(ctx.config as TodoWidgetConfig).sortMode] ?? '手动顺序'}`,
      icon: 'ArrowDownUp',
      action: () => {
        const current = (ctx.config as TodoWidgetConfig).sortMode
        const next = current === 'manual' ? 'priority' : current === 'priority' ? 'due' : 'manual'
        ctx.updateConfig({ sortMode: next } as Partial<TodoWidgetConfig>)
        ctx.notify(`已切换为${TODO_SORT_LABELS[next]}`, 'success', 1600)
      },
    },
  ],
})
