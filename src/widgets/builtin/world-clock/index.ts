import { defineWidget } from '../../types'
import WorldClockCard from './WorldClockCard.vue'
import WorldClockModal from './WorldClockModal.vue'
import {
  normalizeWorldClockConfig,
  WORLD_CLOCK_DEFAULT_CITIES,
  type WorldClockWidgetConfig,
} from './worldClockData'

export const worldClockWidget = defineWidget<WorldClockWidgetConfig>({
  id: 'world-clock',
  name: '世界时钟',
  description: '把多个城市的时钟并排放在桌面上，基于浏览器时区数据离线换算，夏令时自动生效',
  category: 'efficiency',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#0ea5e9',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'lg',
  createDefaultConfig: () => ({
    cities: [...WORLD_CLOCK_DEFAULT_CITIES],
    hour24: true,
    showSeconds: false,
    showDate: true,
    theme: 'glass',
  }),
  normalizeConfig: (raw) => normalizeWorldClockConfig(raw),
  cardComponent: WorldClockCard,
  modalComponent: WorldClockModal,
  getContextMenuItems: (ctx) => [
    {
      label: '管理世界时钟城市',
      icon: 'Globe',
      action: () => ctx.openModal(),
    },
    {
      label: '切换 12 / 24 小时制',
      icon: 'Clock',
      action: () => {
        const current = (ctx.config as WorldClockWidgetConfig).hour24
        ctx.updateConfig({ hour24: !current } as Partial<WorldClockWidgetConfig>)
        ctx.notify(!current ? '已切换为 24 小时制' : '已切换为 12 小时制', 'success', 1600)
      },
    },
  ],
})
