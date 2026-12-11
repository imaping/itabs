<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CalendarRange, PlaneTakeoff, X } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import SelectMenu from '@/components/common/SelectMenu.vue'
import {
  ensureYearHolidaysLoaded,
  formatHolidayRange,
  getHolidayOverview,
  getYearHolidays,
  holidaySourceLabel,
  HOLIDAY_RULES_FOR_UI,
  HOLIDAY_THEMES,
  type HolidayThemeId,
  type HolidayWidgetConfig,
} from './holidayData'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: HolidayWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<HolidayWidgetConfig> | ((prev: HolidayWidgetConfig) => HolidayWidgetConfig),
  ) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (
    widgetId: string,
    options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
  ) => void
  close: () => void
}>()

const now = ref(new Date())
let timer: number | null = null
let loadedYear = -1

function loadYearsFor(y: number) {
  void ensureYearHolidaysLoaded(y)
  void ensureYearHolidaysLoaded(y + 1)
}

onMounted(() => {
  loadedYear = now.value.getFullYear()
  loadYearsFor(loadedYear)
  timer = window.setInterval(() => {
    now.value = new Date()
    if (now.value.getFullYear() !== loadedYear) {
      loadedYear = now.value.getFullYear()
      loadYearsFor(loadedYear)
    }
  }, 60_000)
})

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

const overview = computed(() => getHolidayOverview(props.config, now.value))
const year = computed(() => now.value.getFullYear())
const yearHolidays = computed(() => getYearHolidays(year.value, props.config.customDays || {}))

const dataSourceLabel = computed(() => {
  const items = yearHolidays.value
  if (items.length === 0) return '暂无法获取该年份数据'
  const sources = new Set(items.map((item) => item.source))
  if (sources.size === 1) return holidaySourceLabel(items[0].source)
  return '官方调休 + 规则推算混合'
})

const themeOptions = Object.keys(HOLIDAY_THEMES) as HolidayThemeId[]
const themeSelectOptions = themeOptions.map((key) => ({
  value: key,
  label: HOLIDAY_THEMES[key].name,
}))

const countOptions = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n} 个` }))

function setTheme(theme: HolidayThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme })
}

function setDays(id: string, value: string) {
  if (!props.canEdit) return
  const num = Number.parseInt(value, 10)
  const customDays = { ...(props.config.customDays || {}) }
  if (!Number.isFinite(num) || num < 1) delete customDays[id]
  else customDays[id] = Math.min(15, num)
  props.updateConfig({ customDays })
}

function daysOf(id: string, fallback: number): number {
  return props.config.customDays?.[id] ?? fallback
}
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white shadow-sm">
          <CalendarRange class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">下一个假期</h2>
          <p class="ui-text-muted text-[11px]">
            假期余额、连续放假、请假攻略 · {{ overview.current ? '当前正在休假中' : `距下一个假期还有 ${overview.daysToNext} 天` }}
          </p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭假期弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
      <!-- 左栏：全年假期 -->
      <section class="ui-border flex min-h-0 flex-col gap-3 border-b p-4 md:col-span-7 md:border-r md:border-b-0">
        <div class="flex items-center justify-between">
          <h3 class="ui-text text-xs font-semibold">{{ year }} 年放假安排</h3>
          <span class="ui-text-muted text-[10px]">
            {{ dataSourceLabel }}
          </span>
        </div>

        <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          <div
            v-for="holiday in yearHolidays"
            :key="holiday.id"
            class="ui-surface flex items-center gap-3 rounded-2xl px-3.5 py-2.5"
          >
            <span
              class="h-8 w-1 shrink-0 rounded-full"
              :style="{ backgroundColor: holiday.color }"
            />
            <div class="min-w-0 flex-1">
              <div class="ui-text truncate text-sm font-medium">{{ holiday.name }}</div>
              <div class="ui-text-muted text-[10px]">
                {{ formatHolidayRange(holiday) }} · 共 {{ holiday.days }} 天
              </div>
            </div>
            <div
              v-if="holiday.leave && config.showLeaveTip"
              class="ui-text-muted hidden max-w-[45%] shrink-0 text-right text-[10px] leading-snug sm:block"
            >
              {{ holiday.leave.text }}
            </div>
            <div
              class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
              :style="{ backgroundColor: `${holiday.color}1f`, color: holiday.color }"
            >
              {{ holiday.days }} 天
            </div>
          </div>

          <div v-if="yearHolidays.length === 0" class="ui-text-muted py-10 text-center text-xs">
            暂无法获取该年份的假期数据
          </div>
        </div>

        <p class="ui-text-muted text-[11px]">
          优先使用在线同步的官方调休年表（holiday-cn，多源镜像），该年份未发布或离线时依次退回内置调休表与
          「元旦 / 春节 / 清明 / 劳动节 / 端午 / 中秋 / 国庆」的农历、节气规则推算。
        </p>
      </section>

      <!-- 右栏：设置 -->
      <aside class="flex flex-col gap-3 p-4 md:col-span-5">
        <div class="ui-surface space-y-3 rounded-2xl p-3.5">
          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片主题</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button
                v-for="tid in themeOptions"
                :key="tid"
                type="button"
                class="flex flex-col items-center gap-1 rounded-xl border p-1.5 transition hover:opacity-90"
                :class="
                  config.theme === tid
                    ? 'border-[var(--accent-color)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-[var(--ui-divider)]'
                "
                @click="setTheme(tid)"
              >
                <span class="h-6 w-full rounded-md" :style="{ background: HOLIDAY_THEMES[tid].preview }" />
                <span class="ui-text-muted text-[10px]">{{ HOLIDAY_THEMES[tid].name }}</span>
              </button>
            </div>
          </div>

          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">列表展示数量</div>
            <SelectMenu
              :model-value="config.showCount"
              :options="countOptions"
              size="sm"
              class="w-full"
              @update:modelValue="updateConfig({ showCount: Number($event) })"
            />
          </div>

          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary flex items-center gap-1.5">
              <PlaneTakeoff class="h-3.5 w-3.5" />
              显示请假攻略
            </span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.showLeaveTip"
              :disabled="!canEdit"
              @change="updateConfig({ showLeaveTip: !config.showLeaveTip })"
            />
          </label>
        </div>

        <div class="ui-surface space-y-2 rounded-2xl p-3.5">
          <div class="ui-text-muted text-[11px] font-medium">假期天数（仅规则推算的年份生效）</div>
          <div
            v-for="rule in HOLIDAY_RULES_FOR_UI"
            :key="rule.id"
            class="flex items-center justify-between gap-2 text-xs"
          >
            <span class="ui-text-secondary flex items-center gap-1.5">
              <span class="h-1.5 w-1.5 rounded-full" :style="{ backgroundColor: rule.color }" />
              {{ rule.name }}
            </span>
            <input
              type="number"
              min="1"
              max="15"
              class="ui-input w-16 rounded-lg px-2 py-1 text-center text-xs"
              :value="daysOf(rule.id, rule.days)"
              :disabled="!canEdit"
              @change="setDays(rule.id, ($event.target as HTMLInputElement).value)"
            />
          </div>
          <p class="ui-text-muted text-[10px] leading-relaxed">
            官方在线年表覆盖 2007 年及以后（每年自动扩展），更早或尚未发布的年份使用内置调休表与农历、节气规则推算；
            此处天数仅在规则推算的年份生效。
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
