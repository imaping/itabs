<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Check, Globe, Plus, Search, Trash2, X } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import SelectMenu from '@/components/common/SelectMenu.vue'
import {
  dayOffsetLabel,
  formatCityDate,
  formatCityTime,
  getCityTime,
  resolveCities,
  searchCities,
  WORLD_CLOCK_MAX_CITIES,
  WORLD_CLOCK_THEMES,
  type CityOption,
  type WorldClockThemeId,
  type WorldClockWidgetConfig,
} from './worldClockData'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: WorldClockWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<WorldClockWidgetConfig> | ((prev: WorldClockWidgetConfig) => WorldClockWidgetConfig),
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

const keyword = ref('')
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

const selectedCities = computed(() => resolveCities(props.config.cities || []))
const selectedIds = computed(() => new Set(selectedCities.value.map((city) => city.id)))
const candidates = computed(() => searchCities(keyword.value).slice(0, 24))

const themeOptions = Object.keys(WORLD_CLOCK_THEMES) as WorldClockThemeId[]
const themeSelectOptions = themeOptions.map((key) => ({
  value: key,
  label: WORLD_CLOCK_THEMES[key].name,
}))

function addCity(city: CityOption) {
  if (!props.canEdit) return
  if (selectedIds.value.has(city.id)) return
  if (selectedCities.value.length >= WORLD_CLOCK_MAX_CITIES) {
    ui.notify(`最多添加 ${WORLD_CLOCK_MAX_CITIES} 个城市`, 'error')
    return
  }
  props.updateConfig((prev) => ({
    ...prev,
    cities: [...resolveCities(prev.cities || []).map((c) => c.id), city.id],
  }))
}

function removeCity(city: CityOption) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    cities: resolveCities(prev.cities || [])
      .filter((c) => c.id !== city.id)
      .map((c) => c.id),
  }))
}

function makePrimary(city: CityOption) {
  if (!props.canEdit) return
  props.updateConfig((prev) => {
    const rest = resolveCities(prev.cities || []).filter((c) => c.id !== city.id)
    return { ...prev, cities: [city.id, ...rest.map((c) => c.id)] }
  })
  ui.notify(`已将「${city.name}」设为首要城市`, 'success', 1600)
}

function timeOf(city: CityOption): string {
  return formatCityTime(getCityTime(city.tz, now.value), {
    hour24: props.config.hour24,
    showSeconds: props.config.showSeconds,
  })
}

function subLine(city: CityOption): string {
  const time = getCityTime(city.tz, now.value)
  const offset = dayOffsetLabel(time.dayOffset)
  return offset ? `${offset} · ${formatCityDate(time.dateIso)}` : formatCityDate(time.dateIso)
}

function pickTheme(theme: WorldClockThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme })
}
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500 text-white shadow-sm">
          <Globe class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">世界时钟</h2>
          <p class="ui-text-muted text-[11px]">
            已添加 {{ selectedCities.length }}/{{ WORLD_CLOCK_MAX_CITIES }} 个城市 · 基于系统时区库离线换算
          </p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭世界时钟弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
      <!-- 左栏：已选城市 -->
      <aside class="ui-border flex min-h-0 flex-col gap-3 border-b p-4 md:col-span-7 md:border-r md:border-b-0">
        <div class="flex items-center justify-between">
          <h3 class="ui-text text-xs font-semibold">我的时钟</h3>
          <span class="ui-text-muted text-[11px]">点击城市名可设为首要</span>
        </div>

        <div class="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
          <div
            v-for="(city, idx) in selectedCities"
            :key="city.id"
            class="ui-surface flex items-center gap-3 rounded-2xl px-3.5 py-3"
          >
            <div class="flex min-w-0 flex-1 flex-col">
              <button
                type="button"
                class="flex min-w-0 items-center gap-1.5 text-left"
                :title="`设为首要城市（${city.tz}）`"
                @click="makePrimary(city)"
              >
                <span v-if="idx === 0" class="rounded bg-sky-500/15 px-1 text-[9px] text-sky-500 dark:text-sky-300">
                  首要
                </span>
                <span class="ui-text truncate text-sm font-medium">{{ city.name }}</span>
                <span class="ui-text-muted shrink-0 text-[10px]">{{ city.country }}</span>
              </button>
              <span class="ui-text-muted text-[10px]">{{ city.tz }} · {{ subLine(city) }}</span>
            </div>

            <span class="ui-text shrink-0 text-lg font-bold tabular-nums">{{ timeOf(city) }}</span>

            <button
              v-if="canEdit"
              type="button"
              class="ui-icon-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-500"
              aria-label="移除城市"
              @click="removeCity(city)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>

          <div v-if="selectedCities.length === 0" class="ui-text-muted py-10 text-center text-xs">
            还没有添加城市，请在右侧搜索并添加
          </div>
        </div>

        <div v-if="canEdit" class="ui-surface space-y-3 rounded-2xl p-3">
          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片风格</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button
                v-for="tid in themeOptions"
                :key="tid"
                type="button"
                class="rounded-lg border py-1.5 text-[11px] font-medium transition"
                :class="
                  config.theme === tid
                    ? 'border-[var(--accent-color)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-[var(--ui-divider)]'
                "
                @click="pickTheme(tid)"
              >
                {{ WORLD_CLOCK_THEMES[tid].name }}
              </button>
            </div>
          </div>

          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">24 小时制</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.hour24"
              @change="updateConfig({ hour24: !config.hour24 })"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">显示秒</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.showSeconds"
              @change="updateConfig({ showSeconds: !config.showSeconds })"
            />
          </label>
          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">显示日期</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.showDate"
              @change="updateConfig({ showDate: !config.showDate })"
            />
          </label>
        </div>
      </aside>

      <!-- 右栏：城市搜索 -->
      <section class="flex min-h-0 flex-col gap-3 p-4 md:col-span-5">
        <div class="flex items-center gap-2">
          <div class="relative min-w-0 flex-1">
            <Search class="ui-text-muted pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
            <input
              v-model="keyword"
              type="text"
              placeholder="搜索城市 / 国家 / 时区"
              class="ui-input w-full rounded-xl py-2 pr-2.5 pl-8 text-xs"
            />
          </div>
          <SelectMenu
            :model-value="config.theme"
            :options="themeSelectOptions"
            size="sm"
            class="w-24 shrink-0"
            @update:modelValue="updateConfig({ theme: $event as WorldClockThemeId })"
          />
        </div>

        <div class="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          <button
            v-for="city in candidates"
            :key="city.id"
            type="button"
            class="ui-btn-secondary flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left"
            :class="selectedIds.has(city.id) ? 'opacity-55' : ''"
            :disabled="selectedIds.has(city.id) || !canEdit"
            @click="addCity(city)"
          >
            <div class="min-w-0">
              <div class="ui-text flex items-center gap-1.5 text-xs font-medium">
                <span class="truncate">{{ city.name }}</span>
                <span class="ui-text-muted shrink-0 text-[10px]">{{ city.country }}</span>
              </div>
              <span class="ui-text-muted text-[10px]">{{ city.tz }}</span>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <span class="ui-text-muted text-[11px] tabular-nums">{{ timeOf(city) }}</span>
              <Check v-if="selectedIds.has(city.id)" class="h-3.5 w-3.5 text-emerald-500" />
              <Plus v-else class="h-3.5 w-3.5" />
            </div>
          </button>

          <div v-if="candidates.length === 0" class="ui-text-muted py-10 text-center text-xs">
            没有匹配的城市，试试城市拼音或时区名（如 Tokyo / Europe/Paris）
          </div>
        </div>

        <p class="ui-text-muted text-[11px]">
          时区换算完全由浏览器 Intl 时区数据完成，不发起任何网络请求，夏令时会自动生效。
        </p>
      </section>
    </div>
  </div>
</template>
