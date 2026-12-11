<script setup lang="ts">
import { computed, ref } from 'vue'
import { RefreshCw, Utensils } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  EAT_THEMES,
  formatHistoryTime,
  MEAL_LABELS,
  pickEat,
  resolveCurrentEntry,
  type EatEntry,
  type EatWidgetConfig,
  type MealSlot,
} from './eatData'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: EatWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<EatWidgetConfig> | ((prev: EatWidgetConfig) => EatWidgetConfig),
  ) => void
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  openModal?: () => void
}>()

const theme = computed(() => EAT_THEMES[props.config.theme] ?? EAT_THEMES.sunny)
const current = computed<EatEntry | null>(() => resolveCurrentEntry(props.config))
const spinning = ref(false)

const recentHistory = computed(() => props.config.history.slice(0, 3))

function roll() {
  const commit = props.updateConfig
  if (!commit) return
  const result = pickEat(props.config)
  if (!result.entry) return
  spinning.value = true
  window.setTimeout(() => {
    spinning.value = false
  }, 320)
  commit((prev) => ({
    ...prev,
    lastPickId: result.entry?.id ?? prev.lastPickId,
    history: result.nextHistory,
  }))
}

function switchMeal(meal: MealSlot) {
  const commit = props.updateConfig
  if (!commit) return
  const result = pickEat({ ...props.config, meal }, { meal })
  commit((prev) => ({
    ...prev,
    meal,
    lastPickId: result.entry?.id ?? prev.lastPickId,
    history: result.nextHistory,
  }))
}

const meals: MealSlot[] = ['all', 'breakfast', 'lunch', 'dinner', 'night']
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden rounded-[inherit]"
    :class="theme.shell"
  >
    <!-- 1x1：emoji + 菜名 -->
    <div
      v-if="size === '1x1'"
      class="flex h-full w-full flex-col items-center justify-center px-1 text-center"
    >
      <span class="text-2xl leading-none" :class="spinning ? 'animate-bounce' : ''">
        {{ current?.emoji ?? '🍽' }}
      </span>
      <span class="mt-1 w-full truncate text-[9px] opacity-75">{{ current?.name ?? '点击抽取' }}</span>
    </div>

    <!-- 2x1：横向 -->
    <div v-else-if="size === '2x1'" class="flex h-full w-full items-center gap-2.5 px-3">
      <span class="shrink-0 text-2xl leading-none" :class="spinning ? 'animate-bounce' : ''">
        {{ current?.emoji ?? '🍽' }}
      </span>
      <div class="min-w-0 flex-1">
        <div class="truncate text-xs font-semibold">{{ current?.name ?? '今天吃什么？' }}</div>
        <div class="text-[10px] opacity-60">{{ MEAL_LABELS[config.meal] }}</div>
      </div>
      <button
        type="button"
        class="flex shrink-0 items-center gap-1 rounded-lg bg-black/10 px-2 py-1 text-[10px] font-medium transition hover:bg-black/20"
        @click.stop="roll"
      >
        <RefreshCw class="h-3 w-3" />
        换一个
      </button>
    </div>

    <!-- 1x2：竖向 -->
    <div
      v-else-if="size === '1x2'"
      class="flex h-full w-full flex-col items-center justify-center gap-1.5 px-1.5 text-center"
    >
      <span class="text-3xl leading-none" :class="spinning ? 'animate-bounce' : ''">
        {{ current?.emoji ?? '🍽' }}
      </span>
      <span class="line-clamp-2 text-[11px] font-medium leading-tight">{{ current?.name ?? '点我抽一个' }}</span>
      <button
        type="button"
        class="mt-0.5 flex items-center gap-1 rounded-lg bg-black/10 px-2 py-1 text-[10px] font-medium transition hover:bg-black/20"
        @click.stop="roll"
      >
        <RefreshCw class="h-2.5 w-2.5" />
        换一个
      </button>
    </div>

    <!-- 2x2：主菜 + 历史 -->
    <div v-else-if="size === '2x2'" class="flex h-full w-full flex-col p-3">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <Utensils class="h-3.5 w-3.5 shrink-0" :style="{ color: theme.accent }" />
          <span class="text-xs font-semibold">今天吃什么</span>
        </div>
        <span class="rounded-full bg-black/10 px-1.5 py-0.5 text-[9px]">
          {{ MEAL_LABELS[config.meal] }}
        </span>
      </div>

      <div class="my-auto flex flex-col items-center gap-1 text-center">
        <span class="text-4xl leading-none" :class="spinning ? 'animate-bounce' : ''">
          {{ current?.emoji ?? '🍽' }}
        </span>
        <span class="line-clamp-2 text-sm font-semibold">{{ current?.name ?? '今天吃什么？' }}</span>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="flex flex-1 items-center justify-center gap-1 rounded-lg bg-black/12 py-1 text-[10px] font-medium transition hover:bg-black/20"
          @click.stop="roll"
        >
          <RefreshCw class="h-3 w-3" />
          换一个
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1 rounded-lg bg-black/12 px-2 py-1 text-[10px] font-medium transition hover:bg-black/20"
          @click.stop="openModal?.()"
        >
          管理
        </button>
      </div>
    </div>

    <!-- 4x2：大展示 + 餐别切换 + 历史 -->
    <div v-else class="flex h-full w-full items-stretch p-3.5">
      <div class="flex w-[40%] shrink-0 flex-col items-center justify-center gap-1.5 border-r border-black/10 pr-3.5">
        <span class="text-5xl leading-none" :class="spinning ? 'animate-bounce' : ''">
          {{ current?.emoji ?? '🍽' }}
        </span>
        <span class="line-clamp-2 text-center text-sm font-semibold">
          {{ current?.name ?? '今天吃什么？' }}
        </span>
        <button
          type="button"
          class="mt-1 flex items-center gap-1 rounded-lg bg-black/15 px-3 py-1 text-[11px] font-medium transition hover:bg-black/25"
          @click.stop="roll"
        >
          <RefreshCw class="h-3 w-3" />
          换一个
        </button>
      </div>

      <div class="flex min-w-0 flex-1 flex-col justify-center gap-1.5 pl-3.5">
        <div class="flex flex-wrap gap-1">
          <button
            v-for="m in meals"
            :key="m"
            type="button"
            class="rounded-lg px-1.5 py-0.5 text-[10px] font-medium transition"
            :class="config.meal === m ? 'bg-black/25' : 'bg-black/8 hover:bg-black/15'"
            @click.stop="switchMeal(m)"
          >
            {{ MEAL_LABELS[m] }}
          </button>
        </div>

        <div class="space-y-1">
          <div
            v-for="item in recentHistory"
            :key="`${item.id}-${item.at}`"
            class="flex items-center justify-between gap-2 rounded-lg bg-black/8 px-2 py-0.5"
          >
            <span class="flex min-w-0 items-center gap-1.5">
              <span class="shrink-0 text-[11px]">{{ item.emoji }}</span>
              <span class="truncate text-[10px] opacity-85">{{ item.name }}</span>
            </span>
            <span class="shrink-0 text-[9px] opacity-50">{{ formatHistoryTime(item.at) }}</span>
          </div>
          <div v-if="recentHistory.length === 0" class="text-center text-[10px] opacity-55">
            还没有抽取记录，点「换一个」开始吧
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
