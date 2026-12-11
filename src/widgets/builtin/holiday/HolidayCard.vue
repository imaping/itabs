<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CalendarRange, PartyPopper } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  ensureYearHolidaysLoaded,
  formatHolidayRange,
  getHolidayOverview,
  HOLIDAY_THEMES,
  type HolidayOccurrence,
  type HolidayWidgetConfig,
} from './holidayData'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: HolidayWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<HolidayWidgetConfig> | ((prev: HolidayWidgetConfig) => HolidayWidgetConfig),
  ) => void
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  openModal?: () => void
}>()

const now = ref(new Date())
let timer: number | null = null
let loadedYear = -1

/** 官方调休年表按年拉取（跨年假期需要下一年，故一并预取） */
function loadYearsFor(date: Date) {
  void ensureYearHolidaysLoaded(date.getFullYear())
  void ensureYearHolidaysLoaded(date.getFullYear() + 1)
}

onMounted(() => {
  loadedYear = now.value.getFullYear()
  loadYearsFor(now.value)
  // 跨天刷新即可，避免每秒计算假期区间
  timer = window.setInterval(() => {
    now.value = new Date()
    if (now.value.getFullYear() !== loadedYear) {
      loadedYear = now.value.getFullYear()
      loadYearsFor(now.value)
    }
  }, 60_000)
})

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

const theme = computed(() => HOLIDAY_THEMES[props.config.theme] ?? HOLIDAY_THEMES.glass)
const overview = computed(() => getHolidayOverview(props.config, now.value))

const focus = computed<HolidayOccurrence | null>(
  () => overview.value.current ?? overview.value.next,
)

const isOngoing = computed(() => Boolean(overview.value.current))
const focusDays = computed(() => (isOngoing.value ? overview.value.currentDayIndex : overview.value.daysToNext))

const restList = computed(() =>
  overview.value.upcoming.filter((item) => item.id !== focus.value?.id).slice(0, 4),
)

const listLimit = computed(() => {
  if (props.size === '1x2') return 2
  if (props.size === '4x2') return 4
  return 3
})
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden rounded-[inherit]"
    :class="theme.shell"
  >
    <!-- 无数据兜底 -->
    <div
      v-if="!focus"
      class="flex h-full w-full flex-col items-center justify-center gap-1 opacity-70"
    >
      <CalendarRange class="h-5 w-5" />
      <span class="text-[10px]">暂无假期数据</span>
    </div>

    <!-- 1x1：下一假期倒计时 -->
    <div
      v-else-if="size === '1x1'"
      class="flex h-full w-full flex-col items-center justify-center px-1 text-center"
    >
      <span class="max-w-full truncate text-[9px] opacity-70">{{ focus.name }}</span>
      <span class="mt-0.5 text-xl font-bold leading-none">{{ focusDays }}</span>
      <span class="mt-0.5 text-[9px] opacity-60">{{ isOngoing ? '天假期中' : '天后放假' }}</span>
    </div>

    <!-- 2x1：横向摘要 -->
    <div v-else-if="size === '2x1'" class="flex h-full w-full items-center justify-between gap-2 px-3.5">
      <div class="min-w-0">
        <div class="flex items-center gap-1">
          <PartyPopper v-if="isOngoing" class="h-3 w-3 shrink-0" :style="{ color: theme.accent }" />
          <span class="truncate text-xs font-semibold">{{ focus.name }}</span>
        </div>
        <div class="mt-0.5 text-[10px] opacity-65">{{ formatHolidayRange(focus) }}</div>
      </div>
      <div class="flex shrink-0 items-baseline gap-1">
        <span class="text-[10px] opacity-70">{{ isOngoing ? '假期第' : '还有' }}</span>
        <span class="text-2xl font-bold leading-none">{{ focusDays }}</span>
        <span class="text-[10px] opacity-75">{{ isOngoing ? '天' : '天' }}</span>
      </div>
    </div>

    <!-- 1x2：竖排假期列表 -->
    <div v-else-if="size === '1x2'" class="flex h-full w-full flex-col justify-center gap-2 px-2.5 py-2">
      <div v-for="item in [focus, ...restList.slice(0, listLimit - 1)]" :key="item.id" class="min-w-0">
        <div class="flex items-baseline justify-between gap-1">
          <span class="truncate text-[10px] font-medium opacity-80">{{ item.name }}</span>
          <span class="shrink-0 text-[9px] opacity-55">{{ item.days }}天</span>
        </div>
        <span class="text-[9px] opacity-50">{{ formatHolidayRange(item) }}</span>
      </div>
    </div>

    <!-- 2x2：主假期 + 列表 -->
    <div v-else-if="size === '2x2'" class="flex h-full w-full flex-col p-3">
      <div class="flex items-center justify-between">
        <div class="flex min-w-0 items-center gap-1.5">
          <PartyPopper v-if="isOngoing" class="h-3.5 w-3.5 shrink-0" :style="{ color: theme.accent }" />
          <span class="truncate text-xs font-semibold">{{ focus.name }}</span>
        </div>
        <span class="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[9px]">
          {{ focus.days }} 天
        </span>
      </div>

      <div class="my-1.5 flex items-baseline gap-1.5">
        <span class="text-3xl font-bold leading-none">{{ focusDays }}</span>
        <span class="text-[10px] opacity-70">{{ isOngoing ? '天假期进行中' : '天后开始放假' }}</span>
      </div>
      <div class="text-[10px] opacity-60">{{ formatHolidayRange(focus) }}</div>

      <div class="mt-1.5 flex min-h-0 flex-1 flex-col justify-end gap-1">
        <div
          v-for="item in restList.slice(0, listLimit - 1)"
          :key="item.id"
          class="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2 py-0.5"
        >
          <span class="flex min-w-0 items-center gap-1">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full" :style="{ backgroundColor: item.color }" />
            <span class="truncate text-[10px] opacity-85">{{ item.name }}</span>
          </span>
          <span class="shrink-0 text-[10px] font-medium opacity-75">{{ item.days }}天</span>
        </div>
      </div>
    </div>

    <!-- 4x2：主假期 + 列表 + 请假攻略 -->
    <div v-else class="flex h-full w-full items-stretch p-3.5">
      <div class="flex w-[42%] shrink-0 flex-col justify-between border-r border-white/15 pr-3.5">
        <div class="flex items-center gap-1.5">
          <PartyPopper v-if="isOngoing" class="h-3.5 w-3.5 shrink-0" :style="{ color: theme.accent }" />
          <span class="truncate text-sm font-semibold">{{ focus.name }}</span>
          <span class="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[9px]">{{ focus.days }} 天</span>
        </div>
        <div class="flex items-baseline gap-1.5">
          <span class="text-4xl font-bold leading-none">{{ focusDays }}</span>
          <span class="text-[11px] opacity-75">{{ isOngoing ? '天假期进行中' : '天后放假' }}</span>
        </div>
        <div class="text-[10px] opacity-60">{{ formatHolidayRange(focus) }}</div>
        <div
          v-if="config.showLeaveTip && focus.leave"
          class="rounded-lg bg-white/10 px-2 py-1 text-[10px] leading-snug opacity-85"
        >
          {{ focus.leave.text }}
        </div>
      </div>

      <div class="flex min-w-0 flex-1 flex-col justify-center gap-1.5 pl-3.5">
        <div
          v-for="item in restList.slice(0, listLimit)"
          :key="item.id"
          class="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2.5 py-1"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full" :style="{ backgroundColor: item.color }" />
            <span class="truncate text-[11px] opacity-90">{{ item.name }}</span>
          </span>
          <span class="shrink-0 text-[10px] opacity-60">{{ formatHolidayRange(item) }}</span>
          <span class="shrink-0 text-[11px] font-semibold opacity-80">{{ item.days }}天</span>
        </div>
        <div v-if="restList.length === 0" class="text-center text-[11px] opacity-60">
          本年度假期已全部结束，明年安排已自动接续
        </div>
      </div>
    </div>
  </div>
</template>
