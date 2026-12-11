import { defineWidget } from '../../types'
import ClockCard from './ClockCard.vue'
import ClockModal from './ClockModal.vue'
import { createDefaultClockConfig, normalizeClockConfig, type ClockWidgetConfig } from './clockUtils'

export const clockWidget = defineWidget<ClockWidgetConfig>({
  id: 'clock',
  name: '时钟',
  description: '可自由摆放的数字时钟卡片，支持数字字体、日期、星期与农历，5 档尺寸自适应',
  category: 'life',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#0f172a',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x1',
  previewSizes: ['2x1', '2x2', '4x2', '1x2', '1x1'],
  modalSize: 'lg',
  createDefaultConfig: () => createDefaultClockConfig(),
  normalizeConfig: (raw) => normalizeClockConfig(raw),
  cardComponent: ClockCard,
  modalComponent: ClockModal,
  getContextMenuItems: (ctx) => [
    {
      label: '时钟外观与格式',
      icon: 'Clock',
      action: () => ctx.openModal(),
    },
    {
      label: '切换 12 / 24 小时制',
      icon: 'RefreshCw',
      action: () => {
        const current = (ctx.config as ClockWidgetConfig).hour24
        ctx.updateConfig({ hour24: !current } as Partial<ClockWidgetConfig>)
        ctx.notify(!current ? '已切换为 24 小时制' : '已切换为 12 小时制', 'success', 1600)
      },
    },
  ],
})
