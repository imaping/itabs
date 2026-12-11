<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Clock, X } from 'lucide-vue-next'
import { CLOCK_FONTS } from '@shared/presets'
import { GRID_SIZE_META } from '@shared/grid'
import type { GridSize, WidgetItem } from '@shared/schema'
import SelectMenu from '@/components/common/SelectMenu.vue'
import {
  CLOCK_SCALE_MAX,
  CLOCK_SCALE_MIN,
  CLOCK_THEMES,
  formatClockDate,
  formatClockTime,
  resolveClockFont,
  type ClockThemeId,
  type ClockWidgetConfig,
} from './clockUtils'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: ClockWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<ClockWidgetConfig> | ((prev: ClockWidgetConfig) => ClockWidgetConfig),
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

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

const fontOptions = CLOCK_FONTS.map((font) => ({ value: font.id, label: font.label }))
const themeOptions = Object.keys(CLOCK_THEMES) as ClockThemeId[]
const sizeOptions: GridSize[] = ['1x1', '2x1', '1x2', '2x2', '4x2']

const previewClock = computed(() =>
  formatClockTime(now.value, {
    hour24: props.config.hour24,
    showSeconds: props.config.showSeconds,
  }),
)

const previewDate = computed(() =>
  formatClockDate(now.value, {
    showDate: props.config.showDate,
    showWeekday: props.config.showWeekday,
    showLunar: props.config.showLunar,
  }),
)

const previewFont = computed(() => resolveClockFont(props.config.fontFamily))
const previewTheme = computed(() => CLOCK_THEMES[props.config.theme] ?? CLOCK_THEMES.glass)

const previewStyle = computed(() => {
  if (props.config.theme === 'accent') {
    return {
      background:
        'linear-gradient(135deg, var(--accent-color), color-mix(in srgb, var(--accent-color) 55%, #0f172a))',
    }
  }
  return {}
})

const previewFontSize = computed(() => Math.round(56 * props.config.scale))

function toggle(key: 'hour24' | 'showSeconds' | 'showDate' | 'showWeekday' | 'showLunar' | 'bold') {
  if (!props.canEdit) return
  props.updateConfig({ [key]: !props.config[key] } as Partial<ClockWidgetConfig>)
}

function setTheme(theme: ClockThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme })
}

function setScale(value: string) {
  if (!props.canEdit) return
  props.updateConfig({ scale: Number(value) })
}

const switchItems = computed(() => [
  { key: 'hour24' as const, label: '24 小时制', hint: '关闭后显示 AM / PM' },
  { key: 'showSeconds' as const, label: '显示秒', hint: '秒级跳动会增加渲染开销' },
  { key: 'showDate' as const, label: '显示日期', hint: '公历月日' },
  { key: 'showWeekday' as const, label: '显示星期', hint: '星期几' },
  { key: 'showLunar' as const, label: '显示农历', hint: '如「十一月初三」' },
  { key: 'bold' as const, label: '数字加粗', hint: '更醒目的时间展示' },
])
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-700 text-white shadow-sm">
          <Clock class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">桌面时钟</h2>
          <p class="ui-text-muted text-[11px]">独立数字时钟组件，字体、主题、日期与农历均可单独配置</p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭时钟弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
      <!-- 左栏：实时预览 -->
      <section class="ui-border flex flex-col gap-3 border-b p-4 md:col-span-6 md:border-r md:border-b-0">
        <div
          class="flex min-h-[160px] flex-1 flex-col items-center justify-center gap-2 rounded-2xl px-4 py-6 shadow-inner"
          :class="previewTheme.shell"
          :style="previewStyle"
        >
          <div class="flex items-baseline gap-1.5">
            <span
              class="leading-none tracking-tight tabular-nums"
              :style="{
                fontSize: `${previewFontSize}px`,
                fontFamily: previewFont,
                fontWeight: config.bold ? 700 : 400,
              }"
            >
              {{ previewClock.time }}
            </span>
            <span v-if="previewClock.meridiem" class="text-xs opacity-60">
              {{ previewClock.meridiem }}
            </span>
          </div>
          <span v-if="previewDate" class="text-[11px] tracking-wide" :class="previewTheme.muted">
            {{ previewDate }}
          </span>
        </div>

        <div class="ui-surface rounded-2xl p-3">
          <div class="mb-2 flex items-center justify-between text-[11px]">
            <span class="ui-text-muted font-medium">字号缩放</span>
            <span class="ui-text">{{ Math.round(config.scale * 100) }}%</span>
          </div>
          <input
            type="range"
            class="w-full"
            :min="CLOCK_SCALE_MIN"
            :max="CLOCK_SCALE_MAX"
            step="0.05"
            :value="config.scale"
            :disabled="!canEdit"
            @input="setScale(($event.target as HTMLInputElement).value)"
          />
        </div>

        <div class="ui-surface rounded-2xl p-3">
          <div class="ui-text-muted mb-2 text-[11px] font-medium">组件尺寸</div>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="option in sizeOptions"
              :key="option"
              type="button"
              class="rounded-lg px-2.5 py-1 text-[11px] font-medium transition"
              :class="item.size === option ? 'ui-btn-accent' : 'ui-btn-secondary'"
              @click="setSize(option)"
            >
              {{ GRID_SIZE_META[option].shortLabel }}
            </button>
          </div>
        </div>
      </section>

      <!-- 右栏：配置 -->
      <aside class="flex flex-col gap-3 p-4 md:col-span-6">
        <div class="ui-surface space-y-3 rounded-2xl p-3.5">
          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">数字字体</div>
            <SelectMenu
              :model-value="config.fontFamily"
              :options="fontOptions"
              size="md"
              class="w-full"
              @update:modelValue="updateConfig({ fontFamily: String($event) })"
            />
          </div>

          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片主题</div>
            <div class="grid grid-cols-4 gap-1.5">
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
                <span
                  class="h-6 w-full rounded-md"
                  :style="{ background: CLOCK_THEMES[tid].preview }"
                />
                <span class="ui-text-muted text-[10px]">{{ CLOCK_THEMES[tid].name }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="ui-surface divide-y divide-[var(--ui-divider)] rounded-2xl px-3.5">
          <label
            v-for="row in switchItems"
            :key="row.key"
            class="flex cursor-pointer items-center justify-between gap-3 py-2.5"
          >
            <span class="min-w-0">
              <span class="ui-text block text-xs font-medium">{{ row.label }}</span>
              <span class="ui-text-muted block text-[10px]">{{ row.hint }}</span>
            </span>
            <input
              type="checkbox"
              class="h-4 w-4 shrink-0 rounded"
              :checked="config[row.key]"
              :disabled="!canEdit"
              @change="toggle(row.key)"
            />
          </label>
        </div>

        <p class="ui-text-muted text-[11px]">
          提示：桌面顶部的固定时钟在「设置 → 时钟」里配置；本组件是可自由摆放的独立时钟卡片。
        </p>
      </aside>
    </div>
  </div>
</template>
