import { defineWidget } from '../../types'
import EatCard from './EatCard.vue'
import EatModal from './EatModal.vue'
import { createDefaultEatConfig, MEAL_LABELS, normalizeEatConfig, type EatWidgetConfig } from './eatData'

export const eatWidget = defineWidget<EatWidgetConfig>({
  id: 'eat',
  name: '今天吃什么',
  description: '纠结吃什么？从自定义候选池按早餐 / 午餐 / 晚餐 / 夜宵随机抽取，记录抽取历史',
  category: 'life',
  kind: 'widget',
  author: 'itabs',
  version: '1.0.0',
  accentColor: '#f59e0b',
  supportedSizes: ['1x1', '2x1', '1x2', '2x2', '4x2'],
  defaultSize: '2x2',
  previewSizes: ['2x2', '4x2', '2x1', '1x2', '1x1'],
  modalSize: 'lg',
  createDefaultConfig: () => createDefaultEatConfig(),
  normalizeConfig: (raw) => normalizeEatConfig(raw),
  cardComponent: EatCard,
  modalComponent: EatModal,
  getContextMenuItems: (ctx) => [
    {
      label: '管理吃什么候选池',
      icon: 'Utensils',
      action: () => ctx.openModal(),
    },
    {
      label: '随机换一个',
      icon: 'RefreshCw',
      action: () => {
        const config = ctx.config as EatWidgetConfig
        const meals = Object.keys(MEAL_LABELS) as Array<keyof typeof MEAL_LABELS>
        const nextMeal = meals[(meals.indexOf(config.meal) + 1) % meals.length] ?? 'all'
        ctx.updateConfig({ meal: nextMeal, lastPickId: '' } as Partial<EatWidgetConfig>)
        ctx.notify(`已切换到${MEAL_LABELS[nextMeal]}`, 'info', 1500)
      },
    },
  ],
})
