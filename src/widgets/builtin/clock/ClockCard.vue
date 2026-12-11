<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  CLOCK_THEMES,
  formatClockDate,
  formatClockTime,
  resolveClockFont,
  type ClockWidgetConfig,
} from './clockUtils'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: ClockWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<ClockWidgetConfig> | ((prev: ClockWidgetConfig) => ClockWidgetConfig),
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

const theme = computed(() => CLOCK_THEMES[props.config.theme] ?? CLOCK_THEMES.glass)
const fontFamily = computed(() => resolveClockFont(props.config.fontFamily))

const clock = computed(() =>
  formatClockTime(now.value, {
    hour24: props.config.hour24,
    showSeconds: props.config.showSeconds,
  }),
)

const dateLine = computed(() =>
  formatClockDate(now.value, {
    showDate: props.config.showDate,
    showWeekday: props.config.showWeekday,
    showLunar: props.config.showLunar,
  }),
)

/** 各尺寸的时间字号（px），再乘以用户缩放系数 */
const baseFontSize = computed(() => {
  const height = props.cardHeight ?? 0
  const bySize: Record<GridSize, number> = {
    '1x1': 22,
    '2x1': 30,
    '1x2': 32,
    '2x2': 46,
    '4x2': 64,
  }
  const fallback = bySize[props.size] ?? 34
  if (!height) return fallback
  // 有真实卡片高度时按比例自适应，避免小屏溢出
  const ratio: Record<GridSize, number> = {
    '1x1': 0.3,
    '2x1': 0.42,
    '1x2': 0.3,
    '2x2': 0.42,
    '4x2': 0.46,
  }
  return Math.max(18, Math.round(height * (ratio[props.size] ?? 0.36)))
})

const timeFontSize = computed(() => Math.round(baseFontSize.value * props.config.scale))

const shellStyle = computed(() => {
  if (props.config.theme === 'accent') {
    return { background: 'linear-gradient(135deg, var(--accent-color), color-mix(in srgb, var(--accent-color) 55%, #0f172a))' }
  }
  return {}
})
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[inherit]"
    :class="theme.shell"
    :style="shellStyle"
  >
    <!-- 1x1：仅时间 -->
    <div
      v-if="size === '1x1'"
      class="flex h-full w-full flex-col items-center justify-center px-1 text-center"
    >
      <span
        class="leading-none tracking-tight tabular-nums"
        :style="{
          fontSize: `${timeFontSize}px`,
          fontFamily,
          fontWeight: config.bold ? 700 : 400,
        }"
      >
        {{ clock.time }}
      </span>
      <span v-if="clock.meridiem" class="mt-0.5 text-[8px] opacity-60">{{ clock.meridiem }}</span>
    </div>

    <!-- 2x1：横向时间 + 日期 -->
    <div v-else-if="size === '2x1'" class="flex h-full w-full items-center justify-between gap-2 px-3.5">
      <span
        class="shrink-0 leading-none tracking-tight tabular-nums"
        :style="{
          fontSize: `${timeFontSize}px`,
          fontFamily,
          fontWeight: config.bold ? 700 : 400,
        }"
      >
        {{ clock.time }}
      </span>
      <div class="min-w-0 text-right">
        <span v-if="clock.meridiem" class="text-[10px] opacity-60">{{ clock.meridiem }}</span>
        <div class="truncate text-[10px]" :class="theme.muted">{{ dateLine }}</div>
      </div>
    </div>

    <!-- 1x2：竖向 -->
    <div
      v-else-if="size === '1x2'"
      class="flex h-full w-full flex-col items-center justify-center gap-1.5 px-1.5 text-center"
    >
      <span
        class="leading-none tracking-tight tabular-nums"
        :style="{
          fontSize: `${timeFontSize}px`,
          fontFamily,
          fontWeight: config.bold ? 700 : 400,
        }"
      >
        {{ clock.time }}
      </span>
      <span v-if="clock.meridiem" class="text-[9px] opacity-60">{{ clock.meridiem }}</span>
      <span class="line-clamp-2 text-[10px] leading-tight" :class="theme.muted">{{ dateLine }}</span>
    </div>

    <!-- 2x2：大时间 + 日期 -->
    <div
      v-else-if="size === '2x2'"
      class="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center"
    >
      <div class="flex items-baseline gap-1">
        <span
          class="leading-none tracking-tight tabular-nums"
          :style="{
            fontSize: `${timeFontSize}px`,
            fontFamily,
            fontWeight: config.bold ? 700 : 400,
          }"
        >
          {{ clock.time }}
        </span>
        <span v-if="clock.meridiem" class="text-[10px] opacity-60">{{ clock.meridiem }}</span>
      </div>
      <span v-if="dateLine" class="text-[11px] tracking-wide" :class="theme.muted">
        {{ dateLine }}
      </span>
    </div>

    <!-- 4x2：超大居中 -->
    <div v-else class="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
      <div class="flex items-baseline gap-2">
        <span
          class="leading-none tracking-tight tabular-nums"
          :style="{
            fontSize: `${timeFontSize}px`,
            fontFamily,
            fontWeight: config.bold ? 700 : 400,
          }"
        >
          {{ clock.time }}
        </span>
        <span v-if="clock.meridiem" class="text-xs opacity-60">{{ clock.meridiem }}</span>
      </div>
      <span v-if="dateLine" class="text-xs tracking-[0.18em]" :class="theme.muted">
        {{ dateLine }}
      </span>
    </div>
  </div>
</template>
