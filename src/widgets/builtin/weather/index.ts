import type { WeatherLocation } from '@shared/schema'
import { defineWidget } from '../../types'
import WeatherCard from './WeatherCard.vue'
import WeatherModal from './WeatherModal.vue'
import { loadWeatherData, type WeatherWidgetConfig } from './weatherStore'

function parseLocation(raw: unknown): WeatherLocation | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>
  const lat = Number(obj.latitude)
  const lon = Number(obj.longitude)
  const name = typeof obj.name === 'string' ? obj.name.trim() : ''
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return undefined
  return {
    name,
    admin1: typeof obj.admin1 === 'string' ? obj.admin1 : undefined,
    country: typeof obj.country === 'string' ? obj.country : undefined,
    latitude: lat,
    longitude: lon,
    timezone: typeof obj.timezone === 'string' ? obj.timezone : undefined,
  }
}

export const weatherWidget = defineWidget<WeatherWidgetConfig>({
  id: 'weather',
  name: '天气',
  description: '实时气温、空气质量 AQI、24 小时气温曲线与 7 日预报，支持全球城市搜索与自动定位',
  category: 'life',
  kind: 'widget',
  author: 'MyTab',
  version: '1.0.0',
  accentColor: '#0284c7',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'xl',
  createDefaultConfig: () => ({
    unit: 'C',
  }),
  normalizeConfig: (raw) => ({
    location: parseLocation(raw.location),
    unit: raw.unit === 'F' ? 'F' : 'C',
  }),
  cardComponent: WeatherCard,
  modalComponent: WeatherModal,
  getContextMenuItems: (ctx) => [
    {
      label: '查看天气详情与城市切换',
      icon: 'CloudSun',
      action: () => ctx.openModal(),
    },
    {
      label: '刷新天气数据',
      icon: 'RefreshCw',
      action: () => {
        void loadWeatherData(ctx.config.location, true).then(() => {
          ctx.notify('天气数据已刷新', 'success', 1500)
        })
      },
    },
  ],
})
