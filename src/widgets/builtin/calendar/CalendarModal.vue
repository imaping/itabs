<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Calculator, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Compass, Minus, Moon, Plus, X } from 'lucide-vue-next'
import SelectMenu from '@/components/common/SelectMenu.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  buildDayCell,
  buildMonthGrid,
  ensureYearHolidaysLoaded,
  formatIsoDate,
  getAlmanacDetail,
  getConstellation,
  getDayOfYear,
  getHolidayJumpsForYear,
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
const selectedHolidayJump = ref('')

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

const holidayJumps = computed(() => getHolidayJumpsForYear(viewYear.value))

watch(
  viewYear,
  (y) => {
    void ensureYearHolidaysLoaded(y)
  },
  { immediate: true },
)

const monthCells = computed(() => buildMonthGrid(viewYear.value, viewMonth.value, weekStartsOn.value, today))

const selectedCell = computed(() =>
  buildDayCell(selectedDate.value, selectedDate.value.getMonth(), today),
)

const almanac = computed(() => getAlmanacDetail(selectedDate.value))
const constellation = computed(() => getConstellation(selectedDate.value))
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

const yearSelectOptions = computed(() =>
  yearOptions.value.map((year) => ({ value: year, label: `${year} 年` })),
)

const monthSelectOptions = Array.from({ length: 12 }, (_, index) => ({
  value: index,
  label: `${index + 1} 月`,
}))

const holidaySelectOptions = computed(() => [
  { value: '', label: `${viewYear.value} 假期安排` },
  ...holidayJumps.value.map((item) => ({ value: item.date, label: item.label })),
])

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
  selectedHolidayJump.value = ''
}

function selectDay(date: Date) {
  selectedDate.value = date
  if (date.getFullYear() !== viewYear.value || date.getMonth() !== viewMonth.value) {
    viewYear.value = date.getFullYear()
    viewMonth.value = date.getMonth()
  }
}

function onHolidayJumpSelect(value: string) {
  selectedHolidayJump.value = value
  if (!value) return
  const d = new Date(`${value}T00:00:00`)
  if (!Number.isNaN(d.getTime())) {
    selectDay(d)
  }
}

// 弹窗内滚轮翻月：内容本身可滚动时优先滚动内容（主页卡片不接管滚轮）
let monthWheelCooldown = 0
let monthWheelAccum = 0

function hasScrollableAncestor(el: HTMLElement | null): boolean {
  let node: HTMLElement | null = el?.parentElement ?? null
  while (node) {
    const style = window.getComputedStyle(node)
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 8) {
      return true
    }
    node = node.parentElement
  }
  return false
}

function onMonthWheel(event: WheelEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (target.closest('input, textarea, [role="listbox"]')) return
  if (hasScrollableAncestor(target)) return

  event.preventDefault()
  const stamp = Date.now()
  if (stamp < monthWheelCooldown) return

  monthWheelAccum += event.deltaY
  if (Math.abs(monthWheelAccum) < 30) return

  if (monthWheelAccum > 0) nextMonth()
  else prevMonth()
  monthWheelAccum = 0
  monthWheelCooldown = stamp + 220
}

function toggleWeekStart() {
  if (!props.canEdit) return
  props.updateConfig({ weekStartsOn: weekStartsOn.value === 1 ? 0 : 1 })
}
</script>

<template>
  <div
    class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]"
    :class="activeTab === 'calendar' ? 'lg:h-[min(700px,88vh)]' : ''"
  >
    <!-- 顶栏：居中分段切换（对齐 go.itab.link 日历 / 工具） -->
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white shadow-sm">
          <CalendarIcon class="h-4 w-4" />
        </div>
        <span class="ui-text text-sm font-semibold">万年历 · 老黄历</span>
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

    <!-- 视图一：月历 + 右侧老黄历详情
      桌面端高度固定：宜忌条数、彭祖百忌行数会随日期变化，
      若交给内容撑高，点击非今天日期时弹窗高度会跳动。
    -->
    <div
      v-if="activeTab === 'calendar'"
      class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden"
    >
      <!-- 左侧月历区 -->
      <div class="ui-border flex min-h-0 flex-col overscroll-contain p-5 lg:col-span-8 lg:overflow-y-auto lg:border-r">
        <!-- 工具栏 -->
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="ui-btn-secondary flex h-8 w-8 items-center justify-center rounded-xl"
              title="上个月"
              @click="prevMonth"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>
            <SelectMenu v-model="viewYear" :options="yearSelectOptions" class="min-w-[86px]" />
            <SelectMenu v-model="viewMonth" :options="monthSelectOptions" class="min-w-[66px]" />
            <button
              type="button"
              class="ui-btn-secondary flex h-8 w-8 items-center justify-center rounded-xl"
              title="下个月"
              @click="nextMonth"
            >
              <ChevronRight class="h-4 w-4" />
            </button>

            <SelectMenu
              :model-value="selectedHolidayJump"
              :options="holidaySelectOptions"
              class="min-w-[126px]"
              @update:model-value="onHolidayJumpSelect"
            />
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
        <div class="mb-2 grid grid-cols-7 text-center text-xs font-medium" @wheel="onMonthWheel">
          <div
            v-for="h in weekHeaders"
            :key="h"
            class="py-1"
            :class="h === '六' || h === '日' ? 'text-rose-500 dark:text-rose-400' : 'ui-text-muted'"
          >
            {{ h }}
          </div>
        </div>

        <!-- 6x7 日期网格（弹窗内可用鼠标滚轮翻月） -->
        <div class="grid flex-1 grid-cols-7 gap-1.5" @wheel="onMonthWheel">
          <button
            v-for="cell in monthCells"
            :key="cell.iso"
            type="button"
            class="relative flex min-h-[60px] flex-col items-center justify-center rounded-2xl border p-1.5 transition"
            :class="[
              isSameDay(cell.date, selectedDate)
                ? 'border-[var(--accent-color)] bg-[var(--accent-soft)] shadow-sm'
                : cell.isToday
                  ? 'border-rose-400/70 bg-rose-500/10'
                  : cell.holidayType === 'rest'
                    ? 'border-rose-500/15 bg-rose-500/5 hover:bg-rose-500/10'
                    : 'border-transparent hover:bg-[var(--ui-surface)]',
              !cell.inCurrentMonth ? 'opacity-35' : '',
            ]"
            @click="selectDay(cell.date)"
          >
            <!-- 休 / 班 / 今 角标 -->
            <span
              v-if="cell.holidayType === 'rest'"
              class="absolute top-1 left-1.5 rounded bg-rose-500 px-1 text-[9px] font-semibold text-white"
            >
              休
            </span>
            <span
              v-else-if="cell.holidayType === 'work'"
              class="absolute top-1 left-1.5 rounded bg-slate-500 px-1 text-[9px] font-semibold text-white"
            >
              班
            </span>
            <span
              v-if="cell.isToday"
              class="absolute top-1 right-1.5 rounded bg-[var(--accent-color)] px-1 text-[9px] font-semibold text-white"
            >
              今
            </span>

            <span
              class="text-base font-semibold leading-tight"
              :class="
                cell.holidayType === 'rest' || (cell.isWeekend && cell.holidayType !== 'work')
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'ui-text'
              "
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

      <!-- 右侧选中日期与真实老黄历详情 -->
      <aside
        class="flex min-h-0 flex-col gap-3.5 overflow-y-auto overscroll-contain p-5 lg:col-span-4"
      >
        <div class="rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 p-4 text-center text-white shadow-lg">
          <div class="text-xs opacity-90">
            {{ selectedDate.getFullYear() }}年{{ selectedDate.getMonth() + 1 }}月 · {{ getWeekdayFull(selectedDate) }}
          </div>
          <div class="my-1.5 text-5xl font-bold leading-none">{{ selectedDate.getDate() }}</div>
          <div class="text-xs font-medium">
            农历 {{ selectedCell.lunarFull }}
            <span v-if="selectedCell.festival || selectedCell.solarTerm" class="ml-1 rounded-full bg-white/20 px-2 py-0.5">
              {{ selectedCell.festival || selectedCell.solarTerm }}
            </span>
          </div>
          <div class="mt-2 text-[11px] opacity-90">
            {{ almanac.yearGanZhi }}年（{{ almanac.zodiac }}） · {{ almanac.monthGanZhi }}月 · {{ almanac.dayGanZhi }}日
          </div>
        </div>

        <!-- 年内计数与值神/五行 -->
        <div class="ui-surface grid grid-cols-3 gap-2 rounded-2xl p-3 text-center">
          <div>
            <div class="ui-text-muted text-[10px]">年内第几天</div>
            <div class="ui-text mt-0.5 text-xs font-semibold">{{ selectedDayOfYear }}天 / {{ selectedWeekNum }}周</div>
          </div>
          <div>
            <div class="ui-text-muted text-[10px]">建除 · 值神</div>
            <div class="mt-0.5 text-xs font-semibold" :class="almanac.isYellowRoad ? 'text-amber-500' : 'ui-text'">
              {{ almanac.jianChu }}日 · {{ almanac.zhiShen }}
            </div>
          </div>
          <div>
            <div class="ui-text-muted text-[10px]">纳音 · 星座</div>
            <div class="ui-text mt-0.5 text-xs font-semibold">{{ almanac.dayNaYin }}</div>
          </div>
        </div>

        <!-- 传统宜忌 -->
        <div class="ui-surface space-y-2.5 rounded-2xl p-3.5">
          <div class="flex items-center justify-between text-[11px]">
            <span class="ui-text-muted">
              {{ almanac.isYellowRoad ? '黄道吉日' : '黑道日' }} · {{ constellation }}
            </span>
            <span class="ui-text-muted">
              {{ daysFromToday === 0 ? '今天' : daysFromToday > 0 ? `${daysFromToday} 天后` : `${Math.abs(daysFromToday)} 天前` }}
            </span>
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

        <!-- 冲煞、吉神方位、月相与物候 -->
        <div class="ui-surface space-y-2 rounded-2xl p-3.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="ui-text-muted flex items-center gap-1">
              <Compass class="h-3.5 w-3.5 opacity-75" />
              冲煞
            </span>
            <span class="ui-text font-medium">{{ almanac.clashText }} 煞{{ almanac.shaDirection }}</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="ui-text-muted">吉神方位</span>
            <span class="ui-text text-right font-medium">
              喜{{ almanac.xiShen }} · 福{{ almanac.fuShen }} · 财{{ almanac.caiShen }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="ui-text-muted">贵神方位</span>
            <span class="ui-text font-medium">
              阳贵{{ almanac.yangGuiShen }} · 阴贵{{ almanac.yinGuiShen }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="ui-text-muted flex items-center gap-1">
              <Moon class="h-3.5 w-3.5 opacity-75" />
              月相
            </span>
            <span class="ui-text font-medium">{{ almanac.moonPhase }}</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="ui-text-muted">物候</span>
            <span class="ui-text font-medium">{{ almanac.pentadText }}</span>
          </div>
          <div class="ui-border border-t pt-2 text-[11px] leading-relaxed">
            <span class="ui-text-muted">彭祖百忌：</span>
            <span class="ui-text-secondary">{{ almanac.pengZu }}</span>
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
            <DatePicker v-model="diffStart" class="w-full" />
          </div>
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">结束日期</label>
            <DatePicker v-model="diffEnd" class="w-full" />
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
            <DatePicker v-model="offsetBase" class="w-full" />
          </div>
          <div>
            <label class="ui-text-secondary mb-1 block text-xs">偏移天数（可填负数）</label>
            <div class="ui-input flex items-center gap-1 rounded-xl px-1.5 py-1">
              <button
                type="button"
                class="ui-icon-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                aria-label="减少一天"
                @click="offsetDays = (Number(offsetDays) || 0) - 1"
              >
                <Minus class="h-3.5 w-3.5" />
              </button>
              <input
                v-model.number="offsetDays"
                type="number"
                class="min-w-0 flex-1 appearance-none bg-transparent text-center text-sm outline-none"
              />
              <button
                type="button"
                class="ui-icon-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                aria-label="增加一天"
                @click="offsetDays = (Number(offsetDays) || 0) + 1"
              >
                <Plus class="h-3.5 w-3.5" />
              </button>
            </div>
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
