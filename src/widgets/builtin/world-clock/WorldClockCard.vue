<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Globe } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  dayOffsetLabel,
  formatCityDate,
  formatCityTime,
  getCityTime,
  resolveCities,
  WORLD_CLOCK_THEMES,
  type CityOption,
  type CityTime,
  type WorldClockWidgetConfig,
} from './worldClockData'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: WorldClockWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<WorldClockWidgetConfig> | ((prev: WorldClockWidgetConfig) => WorldClockWidgetConfig),
  ) => void
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  openModal?: () => void
}>()

const now = ref(new Date())
let timer: number | null = null

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

const theme = computed(() => WORLD_CLOCK_THEMES[props.config.theme] ?? WORLD_CLOCK_THEMES.glass)
const cities = computed<CityOption[]>(() => resolveCities(props.config.cities || []))
const primary = computed<CityOption | null>(() => cities.value[0] ?? null)

interface CityRow {
  city: CityOption
  time: CityTime
  clock: string
  offset: string
  date: string
}

const rows = computed<CityRow[]>(() =>
  cities.value.map((city) => {
    const time = getCityTime(city.tz, now.value)
    return {
      city,
      time,
      clock: formatCityTime(time, {
        hour24: props.config.hour24,
        showSeconds: props.config.showSeconds,
      }),
      offset: dayOffsetLabel(time.dayOffset),
      date: formatCityDate(time.dateIso),
    }
  }),
)

const rowLimit = computed(() => {
  if (props.size === '2x1' || props.size === '1x2') return 2
  if (props.size === '2x2') return 4
  if (props.size === '4x2') return 6
  return 1
})

const displayed = computed(() => rows.value.slice(0, rowLimit.value))
const overflowCount = computed(() => Math.max(0, rows.value.length - displayed.value.length))
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden rounded-[inherit]"
    :class="theme.shell"
  >
    <!-- 无城市兜底 -->
    <div
      v-if="!primary"
      class="flex h-full w-full flex-col items-center justify-center gap-1 opacity-70"
    >
      <Globe class="h-5 w-5" />
      <span class="text-[10px]">点击添加城市</span>
    </div>

    <!-- 1x1：主城市时间 -->
    <div
      v-else-if="size === '1x1'"
      class="flex h-full w-full flex-col items-center justify-center px-1 text-center"
    >
      <span class="text-[9px] opacity-65">{{ primary.name }}</span>
      <span class="mt-0.5 text-lg font-bold leading-none tracking-tight">
        {{ displayed[0]?.clock }}
      </span>
      <span class="mt-0.5 text-[9px] opacity-55">
        {{ displayed[0]?.offset || displayed[0]?.date }}
      </span>
    </div>

    <!-- 2x1：横向两城 -->
    <div v-else-if="size === '2x1'" class="flex h-full w-full items-center divide-x" :class="theme.muted">
      <div
        v-for="(row, idx) in displayed"
        :key="row.city.id"
        class="flex min-w-0 flex-1 flex-col justify-center px-2.5"
        :class="idx === 0 ? 'text-current' : ''"
      >
        <div class="flex items-center gap-1">
          <span class="truncate text-[10px] opacity-70">{{ row.city.name }}</span>
          <span v-if="row.offset" class="shrink-0 text-[9px] opacity-55">{{ row.offset }}</span>
        </div>
        <span class="mt-0.5 truncate text-base font-bold leading-none tracking-tight">
          {{ row.clock }}
        </span>
      </div>
    </div>

    <!-- 1x2：竖向两城 -->
    <div v-else-if="size === '1x2'" class="flex h-full w-full flex-col justify-center gap-2 px-2.5">
      <div v-for="row in displayed" :key="row.city.id" class="min-w-0">
        <div class="flex items-baseline justify-between gap-1">
          <span class="truncate text-[10px] opacity-70">{{ row.city.name }}</span>
          <span v-if="row.offset" class="shrink-0 text-[8px] opacity-55">{{ row.offset }}</span>
        </div>
        <span class="text-sm font-bold leading-tight tracking-tight">{{ row.clock }}</span>
      </div>
    </div>

    <!-- 2x2：四城宫格 -->
    <div v-else-if="size === '2x2'" class="grid h-full w-full grid-cols-2 gap-1 p-2.5">
      <div
        v-for="row in displayed"
        :key="row.city.id"
        class="flex min-w-0 flex-col justify-center rounded-lg px-2 py-1"
        :style="{ background: 'color-mix(in srgb, currentColor 6%, transparent)' }"
      >
        <div class="flex items-center gap-1">
          <span class="truncate text-[10px] font-medium opacity-75">{{ row.city.name }}</span>
        </div>
        <span class="mt-0.5 truncate text-base font-bold leading-none tracking-tight">
          {{ row.clock }}
        </span>
        <span class="mt-0.5 text-[9px] opacity-55">
          {{ row.offset || row.date }}
        </span>
      </div>
    </div>

    <!-- 4x2：横向世界时钟条 -->
    <div v-else class="flex h-full w-full flex-col p-3">
      <div class="mb-2 flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <Globe class="h-3.5 w-3.5" :style="{ color: theme.accent }" />
          <span class="text-xs font-semibold">世界时钟</span>
        </div>
        <span class="text-[10px] opacity-55">
          {{ cities.length }} 个城市{{ overflowCount > 0 ? `（显示 ${displayed.length} 个）` : '' }}
        </span>
      </div>
      <div class="grid min-h-0 flex-1 grid-cols-3 gap-2">
        <div
          v-for="row in displayed"
          :key="row.city.id"
          class="flex min-w-0 flex-col justify-center rounded-xl px-2 py-1.5"
          :style="{ background: 'color-mix(in srgb, currentColor 6%, transparent)' }"
        >
          <span class="truncate text-[10px] opacity-70">{{ row.city.name }}</span>
          <span class="mt-0.5 truncate text-sm font-bold leading-tight tracking-tight">
            {{ row.clock }}
          </span>
          <span class="mt-0.5 text-[9px] opacity-50">{{ row.offset || row.date }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
