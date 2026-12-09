import { defineWidget } from '../../types'
import CountdownCard from './CountdownCard.vue'
import CountdownModal from './CountdownModal.vue'
import {
  COUNTDOWN_CATEGORY_META,
  COUNTDOWN_REPEAT_LABELS,
  COUNTDOWN_THEMES,
  createDefaultCountdownEvents,
  type CountdownCategory,
  type CountdownEvent,
  type CountdownRepeat,
  type CountdownThemeId,
  type CountdownWidgetConfig,
} from './countdownUtils'

function sanitizeEvents(raw: unknown): CountdownEvent[] {
  if (!Array.isArray(raw)) return createDefaultCountdownEvents()
  const list: CountdownEvent[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const title = typeof obj.title === 'string' ? obj.title.trim() : ''
    const targetDate = typeof obj.targetDate === 'string' ? obj.targetDate.trim() : ''
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) continue

    const cat = typeof obj.category === 'string' && obj.category in COUNTDOWN_CATEGORY_META
      ? (obj.category as CountdownCategory)
      : 'other'
    const rep = typeof obj.repeat === 'string' && obj.repeat in COUNTDOWN_REPEAT_LABELS
      ? (obj.repeat as CountdownRepeat)
      : 'none'

    list.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : `cd-${crypto.randomUUID().slice(0, 8)}`,
      title: title.slice(0, 40),
      targetDate,
      category: cat,
      repeat: rep,
      pinned: Boolean(obj.pinned),
      note: typeof obj.note === 'string' ? obj.note.slice(0, 120) : undefined,
    })
  }
  return list
}

export const countdownWidget = defineWidget<CountdownWidgetConfig>({
  id: 'countdown',
  name: '倒数日',
  description: '重要纪念日、节日与目标倒计时，支持分类管理、周期循环、多单位换算与生成桌面独立组件',
  category: 'efficiency',
  kind: 'widget',
  author: 'MyTab',
  version: '1.0.0',
  accentColor: '#6366f1',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'xl',
  createDefaultConfig: () => ({
    theme: 'lunar-night',
    events: createDefaultCountdownEvents(),
    standalone: false,
  }),
  normalizeConfig: (raw) => {
    const theme =
      typeof raw.theme === 'string' && raw.theme in COUNTDOWN_THEMES
        ? (raw.theme as CountdownThemeId)
        : 'lunar-night'
    return {
      theme,
      events: sanitizeEvents(raw.events),
      standalone: Boolean(raw.standalone),
    }
  },
  cardComponent: CountdownCard,
  modalComponent: CountdownModal,
  getContextMenuItems: (ctx) => [
    {
      label: '管理倒数日与纪念日',
      icon: 'Clock',
      action: () => ctx.openModal(),
    },
  ],
})
