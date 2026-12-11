<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { Loader2, MapPin } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import WeatherIcon from './WeatherIcon.vue'
import WeatherScene from './WeatherScene.vue'
import {
  describeAqi,
  describeWeatherCode,
  ensureWeatherEntry,
  formatShortWeekday,
  formatTemp,
  loadWeatherData,
  PREVIEW_WEATHER_FALLBACK,
  type WeatherWidgetConfig,
} from './weatherStore'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: WeatherWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
}>()

const entry = computed(() => ensureWeatherEntry(props.config.location))

const weather = computed(() => {
  if (entry.value.data) return entry.value.data
  if (props.preview) return PREVIEW_WEATHER_FALLBACK
  return null
})

const unit = computed(() => props.config.unit || 'C')

const codeInfo = computed(() => {
  const cur = weather.value?.current
  return describeWeatherCode(cur?.weatherCode ?? 2, cur?.isDay ?? true)
})

const aqiInfo = computed(() => describeAqi(weather.value?.aqi?.usAqi))

const todayDaily = computed(() => weather.value?.daily?.[0])

const tempDisplay = computed(() => {
  if (!weather.value) return '--'
  return `${formatTemp(weather.value.current.temperature, unit.value)}°`
})

const cityDisplay = computed(() => {
  return props.config.location?.name || weather.value?.location.name || '定位中'
})

const forecastDays = computed(() => {
  return (weather.value?.daily ?? []).slice(0, 6)
})

function triggerLoad() {
  if (props.preview && entry.value.data) return
  void loadWeatherData(props.config.location, false)
}

onMounted(() => {
  triggerLoad()
})

watch(
  () => [props.config.location?.latitude, props.config.location?.longitude, props.config.location?.name],
  () => {
    triggerLoad()
  },
)
</script>

<template>
  <div class="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[inherit] text-white">
    <!-- 天气背景场景：随实时天气与昼夜变化（对齐 go.itab.link 的 weather-*_d/n） -->
    <WeatherScene
      :code="weather?.current.weatherCode ?? 2"
      :is-day="weather?.current.isDay ?? true"
      :variant="size === '1x1' ? 'mini' : 'card'"
    />

    <!-- 首次无缓存加载态 -->
    <div
      v-if="!weather && entry.loading"
      class="flex h-full w-full flex-col items-center justify-center gap-1.5 text-white/80"
    >
      <Loader2 class="h-5 w-5 animate-spin" />
      <span v-if="size !== '1x1'" class="text-[11px]">获取天气中...</span>
    </div>

    <!-- 1x1 极简图标 -->
    <div
      v-else-if="size === '1x1'"
      class="relative z-10 flex h-full w-full flex-col items-center justify-center px-1 text-center"
    >
      <span class="max-w-full truncate text-[10px] leading-tight text-white/80">{{ cityDisplay }}</span>
      <span class="mt-0.5 text-xl font-bold leading-none tracking-tight">{{ tempDisplay }}</span>
    </div>

    <!-- 2x1 横向紧凑条 -->
    <div
      v-else-if="size === '2x1'"
      class="relative z-10 flex h-full w-full items-center justify-between gap-2 px-3.5"
    >
      <div class="min-w-0">
        <div class="flex items-center gap-1 text-[11px] text-white/80">
          <MapPin class="h-3 w-3 shrink-0" />
          <span class="truncate">{{ cityDisplay }}</span>
        </div>
        <div class="mt-0.5 text-2xl font-bold leading-none tracking-tight">{{ tempDisplay }}</div>
      </div>
      <div class="flex shrink-0 flex-col items-end">
        <div class="flex items-center gap-1">
          <WeatherIcon
            :code="weather?.current.weatherCode ?? 2"
            :is-day="weather?.current.isDay ?? true"
            size-class="h-5 w-5"
          />
          <span class="text-xs font-medium">{{ codeInfo.label }}</span>
        </div>
        <div v-if="todayDaily" class="mt-1 text-[10px] text-white/75">
          {{ formatTemp(todayDaily.tempMin, unit) }}° ~ {{ formatTemp(todayDaily.tempMax, unit) }}°
        </div>
      </div>
    </div>

    <!-- 1x2 纵向瘦条 -->
    <div
      v-else-if="size === '1x2'"
      class="relative z-10 flex h-full w-full flex-col items-center justify-between px-1.5 py-2.5 text-center"
    >
      <span class="max-w-full truncate text-[11px] font-medium text-white/85">{{ cityDisplay }}</span>
      <WeatherIcon
        :code="weather?.current.weatherCode ?? 2"
        :is-day="weather?.current.isDay ?? true"
        size-class="h-6 w-6"
      />
      <div class="text-xl font-bold leading-none">{{ tempDisplay }}</div>
      <div class="text-[10px] text-white/80">{{ codeInfo.label }}</div>
    </div>

    <!-- 2x2 标准天气卡（对齐 go.itab.link） -->
    <div
      v-else-if="size === '2x2'"
      class="relative z-10 flex h-full w-full flex-col justify-between px-3.5 py-3"
    >
      <div class="flex items-start justify-between gap-1">
        <div class="min-w-0">
          <div class="flex items-center gap-1 text-xs font-medium text-white/90">
            <span class="truncate">{{ cityDisplay }}</span>
            <MapPin class="h-3 w-3 shrink-0 opacity-80" />
          </div>
          <div class="mt-1 text-4xl font-semibold leading-none tracking-tight">{{ tempDisplay }}</div>
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1 pt-0.5">
          <WeatherIcon
            :code="weather?.current.weatherCode ?? 2"
            :is-day="weather?.current.isDay ?? true"
            size-class="h-8 w-8"
          />
          <span class="text-xs font-medium text-white/90">{{ codeInfo.label }}</span>
        </div>
      </div>

      <div class="space-y-0.5 text-[11px] text-white/80">
        <div class="flex items-center gap-1.5">
          <span class="rounded-full border px-1.5 py-0.5 text-[10px] leading-4" :class="aqiInfo.badgeClass">
            AQI {{ aqiInfo.label }}{{ weather?.aqi ? `/${weather.aqi.usAqi}` : '' }}
          </span>
        </div>
        <div v-if="todayDaily" class="flex items-center justify-between pt-0.5 text-[11px] text-white/85">
          <span>最高 {{ formatTemp(todayDaily.tempMax, unit) }}°</span>
          <span>最低 {{ formatTemp(todayDaily.tempMin, unit) }}°</span>
        </div>
      </div>
    </div>

    <!-- 4x2 宽屏天气卡（含 6 日预报条，对齐 go.itab.link） -->
    <div
      v-else
      class="relative z-10 flex h-full w-full flex-col justify-between p-3.5"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-baseline gap-2.5 min-w-0">
          <div class="flex items-center gap-1 text-xs font-medium text-white/90">
            <MapPin class="h-3.5 w-3.5 shrink-0 opacity-85" />
            <span class="truncate">{{ cityDisplay }}</span>
          </div>
          <span class="text-3xl font-semibold leading-none tracking-tight">{{ tempDisplay }}</span>
          <span class="rounded-full border px-1.5 text-[10px] leading-4" :class="aqiInfo.badgeClass">
            {{ aqiInfo.label }}{{ weather?.aqi ? ` ${weather.aqi.usAqi}` : '' }}
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-2 text-right">
          <WeatherIcon
            :code="weather?.current.weatherCode ?? 2"
            :is-day="weather?.current.isDay ?? true"
            size-class="h-7 w-7"
          />
          <div>
            <div class="text-xs font-semibold leading-tight">{{ codeInfo.label }}</div>
            <div v-if="todayDaily" class="text-[10px] text-white/75">
              {{ formatTemp(todayDaily.tempMin, unit) }}° ~ {{ formatTemp(todayDaily.tempMax, unit) }}°
            </div>
          </div>
        </div>
      </div>

      <!-- 下半部 6 日天气预报条 -->
      <div class="grid grid-cols-6 gap-1 border-t border-white/15 pt-2 text-center">
        <div
          v-for="(day, idx) in forecastDays"
          :key="day.date"
          class="flex flex-col items-center gap-0.5 rounded-lg py-0.5 transition hover:bg-white/10"
        >
          <span class="text-[10px] text-white/75">{{ formatShortWeekday(day.date, idx) }}</span>
          <WeatherIcon :code="day.weatherCode" :is-day="true" size-class="h-4 w-4" />
          <span class="text-[10px] font-medium leading-tight">
            {{ formatTemp(day.tempMin, unit) }}°/{{ formatTemp(day.tempMax, unit) }}°
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
