<script setup lang="ts">
import { computed, ref } from 'vue'
import { Calculator, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  buildDayCell,
  buildMonthGrid,
  formatIsoDate,
  getAlmanacTips,
  getConstellation,
  getDayOfYear,
  getGanZhiYear,
  getISOWeekNumber,
  getWeekdayFull,
  isSameDay,
  type CalendarWidgetConfig,
} from './calendarData'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: CalendarWidgetConfig
  canEdit: boolean
  updateConfig: (patch: Partial<CalendarWidgetConfig>) => void
  setSize: (size: GridSize) => void
  close: () => void
}>()

const today = new Date()
const activeTab = ref<'calendar' | 'tools'>('calendar')
const viewYear = ref(today.getFullYear())
const viewMonth = ref(today.getMonth()) // 0..11
const selectedDate = ref(new Date(today.getFullYear(), today.getMonth(), today.getDate()))

// 日期工具状态
const diffStart = ref(formatIsoDate(today))
const diffEnd = ref(formatIsoDate(new Date(today.getFullYear() + 1, 0, 1)))
const offsetBase = ref(formatIsoDate(today))
const offsetDays = ref(100)

const weekStartsOn = computed(() => props.config.weekStartsOn)

const weekHeaders = computed(() =>
  weekStartsOn.value === 0
    ? ['日', '一', '二', '三', '四', '五', '六']
    : ['一', '二', '三', '四', '五', '六', '日'],
)

const monthCells = computed(() => buildMonthGrid(viewYear.value, viewMonth.value, weekStartsOn.value, today))

const selectedCell = computed(() =>
  buildDayCell(selectedDate.value, selectedDate.value.getMonth(), today),
)

const ganZhiInfo = computed(() => getGanZhiYear(selectedDate.value))
const constellation = computed(() => getConstellation(selectedDate.value))
const almanac = computed(() => getAlmanacTips(selectedDate.value))
const selectedDayOfYear = computed(() => getDayOfYear(selectedDate.value))
const selectedWeekNum = computed(() => getISOWeekNumber(selectedDate.value))

const daysFromToday = computed(() => {
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const b = new Date(
    selectedDate.value.getFullYear(),
    selectedDate.value.getMonth(),
    selectedDate.value.getDate(),
  ).getTime()
  return Math.round((b - a) / 86_400_000)
})

const yearOptions = computed(() => {
  const list: number[] = []
  for (let y = 1970; y <= 2050; y++) list.push(y)
  return list
})

const diffResult = computed(() => {
  const a = new Date(`${diffStart.value}T00:00:00`)
  const b = new Date(`${diffEnd.value}T00:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null
  const days = Math.round((b.getTime() - a.getTime()) / 86_400_000)
  const absDays = Math.abs(days)
  return {
    days,
    absDays,
    weeks: (absDays / 7).toFixed(1),
    months: (absDays / 30.4375).toFixed(1),
  }
})

const offsetResult = computed(() => {
  const base = new Date(`${offsetBase.value}T00:00:00`)
  if (Number.isNaN(base.getTime())) return null
  const target = new Date(base.getTime() + (Number(offsetDays.value) || 0) * 86_400_000)
  const cell = buildDayCell(target, target.getMonth(), today)
  return {
    iso: formatIsoDate(target),
    weekday: getWeekdayFull(target),
    lunar: cell.lunarFull,
  }
})

function prevMonth() {
  if (viewMonth.value === 0) {
    viewYear.value -= 1
    viewMonth.value = 11
  } else {
    viewMonth.value -= 1
  }
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewYear.value += 1
    viewMonth.value = 0
  } else {
    viewMonth.value += 1
  }
}

function jumpToday() {
  viewYear.value = today.getFullYear()
  viewMonth.value = today.getMonth()
  selectedDate.value = new Date(today.getFullYear(), today.getMonth(), today.getDate())
}

function selectDay(date: Date) {
  selectedDate.value = date
  if (date.getFullYear() !== viewYear.value || date.getMonth() !== viewMonth.value) {
    viewYear.value = date.getFullYear()
    viewMonth.value = date.getMonth()
  }
}

function toggleWeekStart() {
  if (!props.canEdit) return
  props.updateConfig({ weekStartsOn: weekStartsOn.value === 1 ? 0 : 1 })
}
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden">
    <!-- 顶栏：居中分段切换（对齐 go.itab.link 日历 / 工具） -->
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white shadow-sm">
          <CalendarIcon class="h-4 w-4" />
        </div>
        <span class="ui-text text-sm font-semibold">万年历</span>
      </div>

      <div class="ui-surface flex rounded-xl p-1">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-medium transition"
          :class="activeTab === 'calendar' ? 'ui-btn-accent shadow-sm' : 'ui-text-secondary hover:opacity-80'"
          @click="activeTab = 'calendar'"
        >
          <CalendarIcon class="h-3.5 w-3.5" />
          日历
        </button>
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-medium transition"
          :class="activeTab === 'tools' ? 'ui-btn-accent shadow-sm' : 'ui-text-secondary hover:opacity-80'"
          @click="activeTab = 'tools'"
        >
          <Calculator class="h-3.5 w-3.5" />
          工具
        </button>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭日历"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <!-- 视图一：月历 + 右侧老黄历详情 -->
    <div v-if="activeTab === 'calendar'" class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
      <!-- 左侧月历区 -->
      <div class="ui-border flex flex-col p-5 lg:col-span-8 lg:border-r">
        <!-- 工具栏 -->
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="ui-btn-secondary flex h-8 w-8 items-center justify-center rounded-xl"
              title="上个月"
              @click="prevMonth"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>
            <select
              v-model.number="viewYear"
              class="ui-input rounded-xl px-2.5 py-1 text-xs font-medium"
            >
              <option v-for="y in yearOptions" :key="y" :value="y">{{ y }} 年</option>
            </select>
            <select
              v-model.number="viewMonth"
              class="ui-input rounded-xl px-2.5 py-1 text-xs font-medium"
            >
              <option v-for="m in 12" :key="m" :value="m - 1">{{ m }} 月</option>
            </select>
            <button
              type="button"
              class="ui-btn-secondary flex h-8 w-8 items-center justify-center rounded-xl"
              title="下个月"
              @click="nextMonth"
            >
              <ChevronRight class="h-4 w-4" />
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="canEdit"
              type="button"
              class="ui-btn-secondary rounded-xl px-2.5 py-1.5 text-xs"
              @click="toggleWeekStart"
            >
              周起始：{{ weekStartsOn === 1 ? '周一' : '周日' }}
            </button>
            <button
              type="button"
              class="ui-btn-accent rounded-xl px-3 py-1.5 text-xs font-medium"
              @click="jumpToday"
            >
              今天
            </button>
          </div>
        </div>

        <!-- 星期表头 -->
        <div class="mb-2 grid grid-cols-7 text-center text-xs font-medium">
          <div
            v-for="h in weekHeaders"
            :key="h"
            class="py-1"
            :class="h === '六' || h === '日' ? 'text-rose-500' : 'ui-text-muted'"
          >
            {{ h }}
          </div>
        </div>

        <!-- 6x7 日期网格 -->
        <div class="grid flex-1 grid-cols-7 gap-1.5">
          <button
            v-for="cell in monthCells"
            :key="cell.iso"
            type="button"
            class="relative flex min-h-[58px] flex-col items-center justify-center rounded-2xl border p-1.5 transition"
            :class="[
              isSameDay(cell.date, selectedDate)
                ? 'border-[var(--accent-color)] bg-[var(--accent-soft)] shadow-sm'
                : cell.isToday
                  ? 'border-rose-400/60 bg-rose-500/10'
                  : 'border-transparent hover:bg-[var(--ui-surface)]',
              !cell.inCurrentMonth ? 'opacity-35' : '',
            ]"
            @click="selectDay(cell.date)"
          >
            <span
              v-if="cell.isToday"
              class="absolute top-1 right-1.5 rounded bg-rose-500 px-1 text-[9px] font-semibold text-white"
            >
              今
            </span>
            <span
              class="text-base font-semibold leading-tight"
              :class="cell.isWeekend ? 'text-rose-500' : 'ui-text'"
            >
              {{ cell.day }}
            </span>
            <span
              class="mt-0.5 max-w-full truncate text-[10px] leading-tight"
              :class="cell.highlightSub ? 'font-medium text-rose-500' : 'ui-text-muted'"
            >
              {{ cell.subLabel }}
            </span>
          </button>
        </div>
      </div>

      <!-- 右侧选中日期与老黄历详情 -->
      <aside class="flex flex-col gap-4 p-5 lg:col-span-4">
        <div class="rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 p-4 text-center text-white shadow-lg">
          <div class="text-xs opacity-90">
            {{ selectedDate.getFullYear() }}年{{ selectedDate.getMonth() + 1 }}月 · {{ getWeekdayFull(selectedDate) }}
          </div>
          <div class="my-2 text-5xl font-bold leading-none">{{ selectedDate.getDate() }}</div>
          <div class="text-xs font-medium">
            农历 {{ selectedCell.lunarFull }}
            <span v-if="selectedCell.festival || selectedCell.solarTerm" class="ml-1 rounded-full bg-white/20 px-2 py-0.5">
              {{ selectedCell.festival || selectedCell.solarTerm }}
            </span>
          </div>
          <div class="mt-2 text-[11px] opacity-85">
            {{ ganZhiInfo.ganZhi }}（{{ ganZhiInfo.zodiac }}年） · {{ constellation }}
          </div>
        </div>

        <div class="ui-surface grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
          <div>
            <div class="ui-text-muted text-[10px]">年内第几天</div>
            <div class="ui-text mt-0.5 text-sm font-semibold">{{ selectedDayOfYear }}</div>
          </div>
          <div>
            <div class="ui-text-muted text-[10px]">年内第几周</div>
            <div class="ui-text mt-0.5 text-sm font-semibold">第{{ selectedWeekNum }}周</div>
          </div>
          <div>
            <div class="ui-text-muted text-[10px]">距今天数</div>
            <div class="ui-text mt-0.5 text-sm font-semibold">
              {{ daysFromToday === 0 ? '今天' : daysFromToday > 0 ? `+${daysFromToday}天` : `${daysFromToday}天` }}
            </div>
          </div>
        </div>

        <div class="ui-surface space-y-3 rounded-2xl p-4">
          <div class="flex items-center gap-1.5 text-xs font-semibold">
            <Sparkles class="h-3.5 w-3.5 text-amber-500" />
            <span class="ui-text">每日指南</span>
          </div>
          <div class="flex items-start gap-2.5">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-xs font-bold text-emerald-500">
              宜
            </span>
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <span
                v-for="tip in almanac.good"
                :key="tip"
                class="rounded-lg bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600 dark:text-emerald-300"
              >
                {{ tip }}
              </span>
            </div>
          </div>
          <div class="flex items-start gap-2.5">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-xs font-bold text-rose-500">
              忌
            </span>
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <span
                v-for="tip in almanac.avoid"
                :key="tip"
                class="rounded-lg bg-rose-500/10 px-2 py-0.5 text-xs text-rose-600 dark:text-rose-300"
              >
                {{ tip }}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- 视图二：日期计算器工具 -->
    <div v-else class="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
      <div class="ui-surface space-y-4 rounded-2xl p-5">
        <div>
          <h3 class="ui-text text-sm font-semibold">日期间隔计算</h3>
          <p class="ui-text-muted mt-0.5 text-xs">快速计算两个日期之间相隔的天数、周数与月数</p>
        </div>

        <div class="space-y-3">
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">开始日期</label>
            <input v-model="diffStart" type="date" class="ui-input w-full rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">结束日期</label>
            <input v-model="diffEnd" type="date" class="ui-input w-full rounded-xl px-3 py-2 text-sm" />
          </div>
        </div>

        <div v-if="diffResult" class="ui-accent-soft rounded-2xl border p-4 text-center">
          <div class="ui-text-muted text-xs">间隔总天数</div>
          <div class="ui-text mt-1 text-3xl font-bold">{{ diffResult.absDays }} 天</div>
          <div class="ui-text-secondary mt-1.5 text-xs">
            约 {{ diffResult.weeks }} 周 · 约 {{ diffResult.months }} 个月
          </div>
        </div>
      </div>

      <div class="ui-surface space-y-4 rounded-2xl p-5">
        <div>
          <h3 class="ui-text text-sm font-semibold">前后日期推算</h3>
          <p class="ui-text-muted mt-0.5 text-xs">输入正数向后推算，输入负数向前推算目标日期</p>
        </div>

        <div class="space-y-3">
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">基准日期</label>
            <input v-model="offsetBase" type="date" class="ui-input w-full rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">偏移天数（可填负数）</label>
            <input
              v-model.number="offsetDays"
              type="number"
              class="ui-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div v-if="offsetResult" class="ui-accent-soft rounded-2xl border p-4 text-center">
          <div class="ui-text-muted text-xs">推算目标日</div>
          <div class="ui-text mt-1 text-2xl font-bold">{{ offsetResult.iso }}</div>
          <div class="ui-text-secondary mt-1.5 text-xs">
            {{ offsetResult.weekday }} · 农历 {{ offsetResult.lunar }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
