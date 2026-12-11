<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, RefreshCw, Trash2, Utensils, X } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import SelectMenu from '@/components/common/SelectMenu.vue'
import {
  createDefaultEatPool,
  EAT_MAX_POOL,
  EAT_THEMES,
  EMOTICON_CHOICES,
  entriesForMeal,
  formatHistoryTime,
  MEAL_LABELS,
  pickEat,
  resolveCurrentEntry,
  type EatThemeId,
  type EatWidgetConfig,
  type MealSlot,
} from './eatData'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: EatWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<EatWidgetConfig> | ((prev: EatWidgetConfig) => EatWidgetConfig),
  ) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (
    widgetId: string,
    options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
  ) => void
  close: () => void
}>()

const ui = useUiStore()

const newName = ref('')
const newEmoji = ref('🍜')
const newMeal = ref<MealSlot>('all')
const keyword = ref('')

const current = computed(() => resolveCurrentEntry(props.config))
const meals: MealSlot[] = ['all', 'breakfast', 'lunch', 'dinner', 'night']

const mealSelectOptions = meals.map((m) => ({ value: m, label: MEAL_LABELS[m] }))
const themeOptions = Object.keys(EAT_THEMES) as EatThemeId[]
const themeSelectOptions = themeOptions.map((key) => ({ value: key, label: EAT_THEMES[key].name }))

const filteredPool = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const list = entriesForMeal(props.config.pool, props.config.meal)
  if (!q) return list
  return list.filter((entry) => entry.name.toLowerCase().includes(q))
})

function addEntry() {
  if (!props.canEdit) return
  const name = newName.value.trim()
  if (!name) {
    ui.notify('请输入食物名称', 'error')
    return
  }
  if ((props.config.pool || []).length >= EAT_MAX_POOL) {
    ui.notify(`候选池已达上限（${EAT_MAX_POOL} 项）`, 'error')
    return
  }
  props.updateConfig((prev) => ({
    ...prev,
    pool: [
      {
        id: `eat-${crypto.randomUUID().slice(0, 8)}`,
        name: name.slice(0, 40),
        emoji: newEmoji.value || '🍽',
        tags: [newMeal.value],
      },
      ...(prev.pool || []),
    ],
  }))
  newName.value = ''
  ui.notify(`已添加「${name}」`, 'success', 1600)
}

function removeEntry(id: string) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    pool: (prev.pool || []).filter((entry) => entry.id !== id),
    lastPickId: prev.lastPickId === id ? '' : prev.lastPickId,
  }))
}

function resetPool() {
  if (!props.canEdit) return
  props.updateConfig({ pool: createDefaultEatPool(), lastPickId: '' })
  ui.notify('已恢复默认候选池', 'success', 1800)
}

function roll() {
  if (!props.canEdit) return
  const result = pickEat(props.config)
  if (!result.entry) return
  props.updateConfig((prev) => ({
    ...prev,
    lastPickId: result.entry?.id ?? prev.lastPickId,
    history: result.nextHistory,
  }))
  ui.notify(`今天就吃「${result.entry.name}」`, 'success', 1800)
}

function setMeal(meal: MealSlot) {
  if (!props.canEdit) return
  props.updateConfig({ meal })
}

function clearHistory() {
  if (!props.canEdit) return
  props.updateConfig({ history: [] })
  ui.notify('已清空抽取历史', 'info', 1500)
}

function setTheme(theme: EatThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme })
}
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
          <Utensils class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">今天吃什么</h2>
          <p class="ui-text-muted text-[11px]">
            候选池 {{ config.pool.length }} 项 · 历史 {{ config.history.length }} 条 ·
            {{ current ? `当前推荐「${current.name}」` : '还没抽取' }}
          </p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭吃什么弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
      <!-- 左栏：候选池 -->
      <section class="ui-border flex min-h-0 flex-col gap-3 border-b p-4 md:col-span-7 md:border-r md:border-b-0">
        <div class="flex items-center gap-2">
          <SelectMenu
            :model-value="config.meal"
            :options="mealSelectOptions"
            size="sm"
            class="w-28 shrink-0"
            @update:modelValue="setMeal($event as MealSlot)"
          />
          <input
            v-model="keyword"
            type="text"
            placeholder="搜索候选池"
            class="ui-input min-w-0 flex-1 rounded-xl px-3 py-1.5 text-xs"
          />
        </div>

        <form v-if="canEdit" class="ui-surface space-y-2 rounded-2xl p-2.5" @submit.prevent="addEntry">
          <div class="flex items-center gap-1.5">
            <input
              v-model="newName"
              type="text"
              maxlength="40"
              placeholder="添加新的食物（如：番茄牛腩饭）"
              class="ui-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <button type="submit" class="ui-btn-accent flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs">
              <Plus class="h-3 w-3" />
              添加
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button
              v-for="emoji in EMOTICON_CHOICES"
              :key="emoji"
              type="button"
              class="h-6 w-6 rounded-md text-sm transition hover:bg-[var(--ui-surface-hover)]"
              :class="newEmoji === emoji ? 'bg-[var(--ui-surface-hover)] ring-1 ring-[var(--accent-color)]' : ''"
              @click="newEmoji = emoji"
            >
              {{ emoji }}
            </button>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="ui-text-muted text-[10px]">适用餐别</span>
            <button
              v-for="m in meals"
              :key="m"
              type="button"
              class="rounded-lg px-1.5 py-0.5 text-[10px] font-medium transition"
              :class="newMeal === m ? 'ui-btn-accent' : 'ui-btn-secondary'"
              @click="newMeal = m"
            >
              {{ MEAL_LABELS[m] }}
            </button>
          </div>
        </form>

        <div class="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          <div
            v-for="entry in filteredPool"
            :key="entry.id"
            class="ui-surface flex items-center gap-2 rounded-xl px-2.5 py-1.5"
          >
            <span class="shrink-0 text-base">{{ entry.emoji }}</span>
            <div class="min-w-0 flex-1">
              <div class="ui-text truncate text-xs font-medium">{{ entry.name }}</div>
              <div class="ui-text-muted text-[10px]">
                {{ entry.tags.map((t) => MEAL_LABELS[t]).join(' / ') }}
              </div>
            </div>
            <span
              v-if="entry.id === config.lastPickId"
              class="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-600 dark:text-amber-300"
            >
              当前
            </span>
            <button
              v-if="canEdit"
              type="button"
              class="ui-icon-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-rose-500"
              aria-label="移除候选"
              @click="removeEntry(entry.id)"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          </div>

          <div v-if="filteredPool.length === 0" class="ui-text-muted py-10 text-center text-xs">
            当前筛选下没有候选食物
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="ui-btn-accent flex flex-1 items-center justify-center gap-1 rounded-xl py-2 text-xs font-medium"
            @click="roll"
          >
            <RefreshCw class="h-3.5 w-3.5" />
            随机抽一个
          </button>
          <button
            v-if="canEdit"
            type="button"
            class="ui-btn-secondary rounded-xl px-3 py-2 text-xs font-medium"
            @click="resetPool"
          >
            恢复默认
          </button>
        </div>
      </section>

      <!-- 右栏：历史与设置 -->
      <aside class="flex min-h-0 flex-col gap-3 p-4 md:col-span-5">
        <div class="ui-surface space-y-2.5 rounded-2xl p-3.5">
          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片主题</div>
            <SelectMenu
              :model-value="config.theme"
              :options="themeSelectOptions"
              size="sm"
              class="w-full"
              @update:modelValue="setTheme($event as EatThemeId)"
            />
          </div>
          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">避免连续抽到同一项</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.avoidRepeat"
              :disabled="!canEdit"
              @change="updateConfig({ avoidRepeat: !config.avoidRepeat })"
            />
          </label>
        </div>

        <div class="flex items-center justify-between">
          <h3 class="ui-text text-xs font-semibold">抽取历史</h3>
          <button
            v-if="canEdit && config.history.length > 0"
            type="button"
            class="ui-text-muted text-[11px] hover:underline"
            @click="clearHistory"
          >
            清空
          </button>
        </div>

        <div class="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          <div
            v-for="item in config.history"
            :key="`${item.id}-${item.at}`"
            class="ui-surface flex items-center gap-2 rounded-xl px-2.5 py-1.5"
          >
            <span class="shrink-0 text-sm">{{ item.emoji }}</span>
            <span class="ui-text min-w-0 flex-1 truncate text-xs">{{ item.name }}</span>
            <span class="ui-text-muted shrink-0 text-[10px]">{{ formatHistoryTime(item.at) }}</span>
          </div>
          <div v-if="config.history.length === 0" class="ui-text-muted py-8 text-center text-xs">
            还没有抽取记录
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
