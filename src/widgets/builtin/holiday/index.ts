import { defineWidget } from '../../types'
import HolidayCard from './HolidayCard.vue'
import HolidayModal from './HolidayModal.vue'
import { createDefaultHolidayConfig, normalizeHolidayConfig, type HolidayWidgetConfig } from './holidayData'

export const holidayWidget = defineWidget<HolidayWidgetConfig>({
  id: 'next-holiday',
  name: '下一个假期',
  description: '假期余额、下一个假期倒计时、全年放假安排与请假攻略，优先在线同步官方调休年表，缺表年份按农历节气推算',
  category: 'life',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#f43f5e',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'lg',
  createDefaultConfig: () => createDefaultHolidayConfig(),
  normalizeConfig: (raw) => normalizeHolidayConfig(raw),
  cardComponent: HolidayCard,
  modalComponent: HolidayModal,
  getContextMenuItems: (ctx) => [
    {
      label: '查看全年放假安排',
      icon: 'Calendar',
      action: () => ctx.openModal(),
    },
    {
      label: '切换卡片主题',
      icon: 'Sparkles',
      action: () => {
        const current = (ctx.config as HolidayWidgetConfig).theme
        const next = current === 'glass' ? 'light' : current === 'light' ? 'sunset' : 'glass'
        ctx.updateConfig({ theme: next } as Partial<HolidayWidgetConfig>)
        ctx.notify('已切换假期卡片主题', 'success', 1500)
      },
    },
  ],
})
