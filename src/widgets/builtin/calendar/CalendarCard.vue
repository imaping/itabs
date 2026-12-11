<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  buildDayCell,
  buildMonthGrid,
  ensureYearHolidaysLoaded,
  getDayOfYear,
  getISOWeekNumber,
  getWeekdayShort,
  type CalendarWidgetConfig,
} from './calendarData'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: CalendarWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
}>()

const now = ref(new Date())
let timer: number | null = null

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 60_000)
})

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

const year = computed(() => now.value.getFullYear())
const month = computed(() => now.value.getMonth() + 1)
const day = computed(() => now.value.getDate())
const weekday = computed(() => getWeekdayShort(now.value))
const dayOfYear = computed(() => getDayOfYear(now.value))
const weekNum = computed(() => getISOWeekNumber(now.value))
const todayCell = computed(() => buildDayCell(now.value, now.value.getMonth(), now.value))

// 卡片内浏览的月份（0..11），仅通过悬停箭头点击切换（对齐 go.itab.link 台历翻月）；滚轮不接管
const viewYear = ref(now.value.getFullYear())
const viewMonth = ref(now.value.getMonth())
const hovering = ref(false)

const viewMonthLabel = computed(() => `${viewYear.value}年${viewMonth.value + 1}月`)

watch(
  () => `${year.value}-${month.value}`,
  (_next, prev) => {
    // 若此前停留在“今天所在月”，跨月时自动跟随系统时间
    const [prevYear, prevMonth] = (prev ?? '').split('-').map(Number)
    if (viewYear.value === prevYear && viewMonth.value === prevMonth - 1) {
      viewYear.value = year.value
      viewMonth.value = month.value - 1
    }
  },
)

function shiftMonth(step: number) {
  const next = new Date(viewYear.value, viewMonth.value + step, 1)
  viewYear.value = next.getFullYear()
  viewMonth.value = next.getMonth()
}

function resetMonth() {
  viewYear.value = year.value
  viewMonth.value = month.value - 1
}

const weekHeaders = computed(() =>
  props.config.weekStartsOn === 0
    ? ['日', '一', '二', '三', '四', '五', '六']
    : ['一', '二', '三', '四', '五', '六', '日'],
)

const miniMonthCells = computed(() =>
  buildMonthGrid(viewYear.value, viewMonth.value, props.config.weekStartsOn, now.value),
)

const arrowVisibleClass = computed(() =>
  hovering.value ? 'opacity-100' : 'pointer-events-none opacity-0',
)

// 官方调休年表：当前年 + 卡片正在浏览的年份
watch(
  () => viewYear.value,
  (y) => void ensureYearHolidaysLoaded(y),
  { immediate: true },
)
watch(
  () => year.value,
  (y) => void ensureYearHolidaysLoaded(y),
  { immediate: true },
)
</script>

<template>
  <div class="relative h-full w-full" @mouseenter="hovering = true" @mouseleave="hovering = false">
    <!-- 1x1 迷你台历 -->
    <div
      v-if="size === '1x1'"
      class="flex h-full w-full flex-col overflow-hidden bg-white text-slate-900 shadow-inner dark:bg-[#1c1c1e] dark:text-slate-100"
    >
      <div class="flex h-[32%] items-center justify-center bg-gradient-to-r from-rose-500 to-red-500 text-[10px] font-semibold text-white">
        {{ weekday }}
      </div>
      <div class="flex flex-1 items-center justify-center text-2xl font-bold leading-none tracking-tight text-slate-900 dark:text-slate-100">
        {{ day }}
      </div>
    </div>

    <!-- 2x1 横向台历 -->
    <div
      v-else-if="size === '2x1'"
      class="flex h-full w-full overflow-hidden bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100"
    >
      <div class="relative flex w-14 shrink-0 flex-col items-center justify-center bg-gradient-to-b from-rose-500 to-red-500 text-white">
        <button
          type="button"
          class="absolute top-0.5 left-0.5 flex h-4 w-4 items-center justify-center rounded-full transition hover:bg-white/25"
          :class="arrowVisibleClass"
          aria-label="上个月"
          title="上个月"
          @click.stop="shiftMonth(-1)"
        >
          <ChevronLeft class="h-3 w-3" />
        </button>
        <button
          type="button"
          class="rounded px-1 text-[11px] font-semibold transition hover:bg-white/20"
          :title="`回到今天（${month}月）`"
          @click.stop="resetMonth"
        >
          {{ viewMonth + 1 }}月
        </button>
        <span class="mt-0.5 text-[10px] opacity-90">{{ weekday }}</span>
        <button
          type="button"
          class="absolute right-0.5 bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full transition hover:bg-white/25"
          :class="arrowVisibleClass"
          aria-label="下个月"
          title="下个月"
          @click.stop="shiftMonth(1)"
        >
          <ChevronRight class="h-3 w-3" />
        </button>
      </div>
      <div class="flex min-w-0 flex-1 items-center justify-between px-3">
        <span class="text-3xl font-bold leading-none tracking-tight text-slate-900 dark:text-slate-100">{{ day }}</span>
        <div class="min-w-0 text-right">
          <div class="truncate text-xs font-semibold" :class="todayCell.highlightSub ? 'text-rose-500 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'">
            {{ todayCell.festival || todayCell.solarTerm || todayCell.lunarFull }}
          </div>
          <div class="mt-0.5 text-[10px] text-slate-400">第{{ weekNum }}周 · 第{{ dayOfYear }}天</div>
        </div>
      </div>
    </div>

    <!-- 1x2 竖版台历 -->
    <div
      v-else-if="size === '1x2'"
      class="flex h-full w-full flex-col overflow-hidden bg-white text-center text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100"
    >
      <div class="relative flex items-center justify-center bg-gradient-to-r from-rose-500 to-red-500 py-1.5 text-[10px] font-semibold text-white">
        <button
          type="button"
          class="rounded px-1 transition hover:bg-white/20"
          :title="`回到今天（${year}/${month}）`"
          @click.stop="resetMonth"
        >
          {{ viewYear }}/{{ viewMonth + 1 }}
        </button>
      </div>
      <div class="flex flex-1 flex-col items-center justify-center gap-1 px-1">
        <div class="text-3xl font-bold leading-none text-slate-900 dark:text-slate-100">{{ day }}</div>
        <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400">{{ weekday }}</div>
        <div class="max-w-full truncate text-[10px]" :class="todayCell.highlightSub ? 'font-medium text-rose-500 dark:text-rose-400' : 'text-slate-400'">
          {{ todayCell.festival || todayCell.solarTerm || todayCell.lunarFull }}
        </div>
      </div>
    </div>

    <!-- 2x2 经典台历（高度对齐 go.itab.link） -->
    <div
      v-else-if="size === '2x2'"
      class="flex h-full w-full flex-col overflow-hidden rounded-[inherit] bg-white text-center text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100"
    >
      <div class="relative flex h-[22%] min-h-[28px] max-h-[34px] shrink-0 items-center justify-center bg-gradient-to-r from-rose-500 to-red-500 text-xs font-semibold tracking-wide text-white">
        <button
          type="button"
          class="absolute left-1 flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/25"
          :class="arrowVisibleClass"
          aria-label="上个月"
          title="上个月"
          @click.stop="shiftMonth(-1)"
        >
          <ChevronLeft class="h-3 w-3" />
        </button>
        <button
          type="button"
          class="rounded px-1.5 transition hover:bg-white/20"
          :title="`回到今天（${year}年${month}月）`"
          @click.stop="resetMonth"
        >
          {{ viewMonthLabel }}
        </button>
        <button
          type="button"
          class="absolute right-1 flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/25"
          :class="arrowVisibleClass"
          aria-label="下个月"
          title="下个月"
          @click.stop="shiftMonth(1)"
        >
          <ChevronRight class="h-3 w-3" />
        </button>
      </div>
      <div class="flex flex-1 flex-col items-center justify-center px-2 pt-1.5 pb-2.5">
        <div class="text-[42px] font-bold leading-none tracking-tight text-slate-900 dark:text-slate-100">{{ day }}</div>
        <div class="mt-1.5 text-[11px] leading-tight text-slate-400">第{{ dayOfYear }}天 第{{ weekNum }}周</div>
        <div class="mt-1 flex items-center justify-center gap-1.5 text-[11px] leading-tight font-medium text-slate-600 dark:text-slate-300">
          <span :class="todayCell.highlightSub ? 'text-rose-500 dark:text-rose-400' : ''">
            {{ todayCell.festival || todayCell.solarTerm || todayCell.lunarFull }}
          </span>
          <span>{{ weekday }}</span>
        </div>
      </div>
    </div>

    <!-- 4x2 左日期摘要 + 右完整月历（对齐 go.itab.link） -->
    <div
      v-else
      class="flex h-full w-full overflow-hidden bg-white text-slate-900 dark:bg-[#1c1c1e] dark:text-slate-100"
    >
      <!-- 左侧当日大卡 -->
      <div class="flex w-[42%] shrink-0 flex-col border-r border-slate-100 text-center dark:border-white/10">
        <div class="relative flex h-8 shrink-0 items-center justify-center bg-gradient-to-r from-rose-500 to-red-500 text-xs font-semibold text-white">
          <button
            type="button"
            class="absolute left-1 flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/25"
            :class="arrowVisibleClass"
            aria-label="上个月"
            title="上个月"
            @click.stop="shiftMonth(-1)"
          >
            <ChevronLeft class="h-3 w-3" />
          </button>
          <button
            type="button"
            class="rounded px-1.5 transition hover:bg-white/20"
            :title="`回到今天（${year}年${month}月）`"
            @click.stop="resetMonth"
          >
            {{ viewMonthLabel }}
          </button>
          <button
            type="button"
            class="absolute right-1 flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/25"
            :class="arrowVisibleClass"
            aria-label="下个月"
            title="下个月"
            @click.stop="shiftMonth(1)"
          >
            <ChevronRight class="h-3 w-3" />
          </button>
        </div>
        <div class="flex flex-1 flex-col items-center justify-center px-2">
          <div class="text-4xl font-bold leading-none text-slate-900 dark:text-slate-100">{{ day }}</div>
          <div class="mt-1.5 text-[10px] text-slate-400">第{{ dayOfYear }}天 · 第{{ weekNum }}周</div>
          <div class="mt-0.5 text-[11px] font-medium" :class="todayCell.highlightSub ? 'text-rose-500 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'">
            {{ todayCell.lunarFull }} {{ weekday }}
          </div>
        </div>
      </div>

      <!-- 右侧迷你月历 -->
      <div class="flex min-w-0 flex-1 flex-col justify-center px-2.5 py-2">
        <div class="mb-1 grid grid-cols-7 text-center text-[9px] font-semibold text-slate-400">
          <span
            v-for="h in weekHeaders"
            :key="h"
            :class="h === '六' || h === '日' ? 'text-rose-400' : ''"
          >
            {{ h }}
          </span>
        </div>
        <div class="grid flex-1 grid-cols-7 grid-rows-6 items-center gap-y-0 text-center text-[10px]">
          <div
            v-for="cell in miniMonthCells"
            :key="cell.iso"
            class="mx-auto flex h-full max-h-[18px] w-4.5 items-center justify-center rounded-full leading-none font-medium"
            :class="[
              cell.isToday
                ? 'bg-rose-500 text-white shadow-sm'
                : !cell.inCurrentMonth
                  ? 'text-slate-300 dark:text-slate-500'
                  : cell.isWeekend || cell.holidayType === 'rest'
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-300',
            ]"
          >
            {{ cell.day }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
