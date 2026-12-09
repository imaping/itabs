import { defineWidget } from '../../types'
import CalendarCard from './CalendarCard.vue'
import CalendarModal from './CalendarModal.vue'
import type { CalendarWidgetConfig } from './calendarData'

export const calendarWidget = defineWidget<CalendarWidgetConfig>({
  id: 'calendar',
  name: '日历',
  description: '拟物台历卡片与万年历详情，支持农历、节气、传统节日、黄历指南与日期计算工具',
  category: 'efficiency',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#f43f5e',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'lg',
  createDefaultConfig: () => ({
    weekStartsOn: 1,
  }),
  normalizeConfig: (raw) => ({
    weekStartsOn: raw.weekStartsOn === 0 ? 0 : 1,
  }),
  cardComponent: CalendarCard,
  modalComponent: CalendarModal,
  getContextMenuItems: (ctx) => [
    {
      label: '打开万年历与工具',
      icon: 'Calendar',
      action: () => ctx.openModal(),
    },
  ],
})
