<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Compass,
  Droplets,
  Gauge,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Sunrise,
  Thermometer,
  Umbrella,
  X,
} from 'lucide-vue-next'
import type { GridSize, WeatherLocation, WidgetItem } from '@shared/schema'
import { api } from '@/utils/api'
import WeatherIcon from './WeatherIcon.vue'
import WeatherScene from './WeatherScene.vue'
import {
  describeAqi,
  describeWeatherCode,
  describeWindDirection,
  ensureWeatherEntry,
  formatShortWeekday,
  formatTemp,
  loadWeatherData,
  type WeatherWidgetConfig,
} from './weatherStore'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: WeatherWidgetConfig
  canEdit: boolean
  updateConfig: (patch: Partial<WeatherWidgetConfig> | ((prev: WeatherWidgetConfig) => WeatherWidgetConfig)) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  close: () => void
}>()

const searchQuery = ref('')
const searchResults = ref<WeatherLocation[]>([])
const searching = ref(false)
const showDropdown = ref(false)
let searchTimer: number | null = null

const entry = computed(() => ensureWeatherEntry(props.config.location))
const weather = computed(() => entry.value.data)
const unit = computed(() => props.config.unit || 'C')

const codeInfo = computed(() => {
  const cur = weather.value?.current
  return describeWeatherCode(cur?.weatherCode ?? 2, cur?.isDay ?? true)
})

const aqiInfo = computed(() => describeAqi(weather.value?.aqi?.usAqi))
const todayDaily = computed(() => weather.value?.daily?.[0])

const updatedTimeText = computed(() => {
  if (!weather.value?.updatedAt) return ''
  const d = new Date(weather.value.updatedAt)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} 更新`
})

const locationSubtitle = computed(() => {
  const loc = props.config.location || weather.value?.location
  if (!loc) return ''
  return [loc.admin1, loc.country].filter((x) => x && x !== loc.name).join(' · ')
})

// 24小时趋势 SVG 折线计算
const hourlyChart = computed(() => {
  const list = (weather.value?.hourly ?? []).slice(0, 24)
  if (list.length < 2) return null

  const width = 760
  const height = 148
  const padX = 28
  const padTop = 34
  const padBottom = 34

  const temps = list.map((h) => formatTemp(h.temperature, unit.value))
  const minT = Math.min(...temps)
  const maxT = Math.max(...temps)
  const span = Math.max(4, maxT - minT)

  const points = list.map((item, idx) => {
    const x = padX + (idx / (list.length - 1)) * (width - padX * 2)
    const ratio = (temps[idx] - minT) / span
    const y = height - padBottom - ratio * (height - padTop - padBottom)
    const hourLabel = item.time.slice(11, 16)
    return {
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      temp: temps[idx],
      hourLabel,
      pop: item.precipitationProbability,
      showLabel: idx % 3 === 0 || idx === list.length - 1,
    }
  })

  const linePath = points
    .map((p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y}`
      const prev = points[idx - 1]
      const midX = Number(((prev.x + p.x) / 2).toFixed(1))
      return `C ${midX} ${prev.y}, ${midX} ${p.y}, ${p.x} ${p.y}`
    })
    .join(' ')

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - padBottom} L ${points[0].x} ${height - padBottom} Z`

  return { width, height, points, linePath, areaPath }
})

const weeklyBounds = computed(() => {
  const list = weather.value?.daily ?? []
  if (list.length === 0) return { min: 0, max: 30 }
  const mins = list.map((d) => formatTemp(d.tempMin, unit.value))
  const maxs = list.map((d) => formatTemp(d.tempMax, unit.value))
  return {
    min: Math.min(...mins),
    max: Math.max(...maxs),
  }
})

function getTempBarStyle(tempMin: number, tempMax: number) {
  const minVal = formatTemp(tempMin, unit.value)
  const maxVal = formatTemp(tempMax, unit.value)
  const span = Math.max(1, weeklyBounds.value.max - weeklyBounds.value.min)
  const leftPct = ((minVal - weeklyBounds.value.min) / span) * 100
  const widthPct = Math.max(14, ((maxVal - minVal) / span) * 100)
  return {
    left: `${leftPct}%`,
    width: `${Math.min(100 - leftPct, widthPct)}%`,
  }
}

watch(searchQuery, (val) => {
  if (searchTimer !== null) window.clearTimeout(searchTimer)
  const q = val.trim()
  if (!q) {
    searchResults.value = []
    searching.value = false
    return
  }
  searching.value = true
  searchTimer = window.setTimeout(async () => {
    try {
      const res = await api.searchWeatherCity(q)
      searchResults.value = res.items
      showDropdown.value = true
    } catch {
      searchResults.value = []
    } finally {
      searching.value = false
    }
  }, 320)
})

function pickLocation(loc: WeatherLocation) {
  props.updateConfig({ location: loc })
  searchQuery.value = ''
  searchResults.value = []
  showDropdown.value = false
  void loadWeatherData(loc, true)
}

function resetAutoLocation() {
  props.updateConfig((prev) => ({ unit: prev.unit }))
  searchQuery.value = ''
  showDropdown.value = false
  void loadWeatherData(undefined, true)
}

function toggleUnit() {
  props.updateConfig({ unit: unit.value === 'C' ? 'F' : 'C' })
}

function refreshNow() {
  void loadWeatherData(props.config.location, true)
}

onMounted(() => {
  void loadWeatherData(props.config.location, false)
})

onBeforeUnmount(() => {
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer)
    searchTimer = null
  }
})
</script>

<template>
  <div class="relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit] text-white">
    <!-- 展开背景与桌面卡片共用同一套天气场景 -->
    <WeatherScene
      :code="weather?.current.weatherCode ?? 2"
      :is-day="weather?.current.isDay ?? true"
      variant="modal"
    />

    <!-- 极淡暗色层，亮色天气的压暗由场景层自行处理 -->
    <div class="pointer-events-none absolute inset-0 bg-slate-950/14" />

    <!-- 顶栏：定位、更新时间、搜索城市、单位切换与关闭 -->
    <header class="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/12 px-5 py-4">
      <div class="flex min-w-0 items-center gap-2.5">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/12">
          <MapPin class="h-4.5 w-4.5 text-sky-300" />
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h2 class="truncate text-base font-semibold">
              {{ config.location?.name || weather?.location.name || '实时天气' }}
            </h2>
            <span v-if="locationSubtitle" class="hidden truncate text-xs text-white/60 sm:inline">
              {{ locationSubtitle }}
            </span>
          </div>
          <div class="flex items-center gap-2 text-[11px] text-white/60">
            <span>{{ updatedTimeText || '正在同步气象数据' }}</span>
            <span v-if="weather?.provider" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px]">
              {{ weather.provider === 'qweather' ? '和风天气' : 'Open-Meteo' }}
            </span>
            <span v-if="!config.location" class="rounded bg-white/10 px-1.5 py-0.5 text-[10px]">自动定位</span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <!-- 城市搜索 -->
        <div v-if="canEdit" class="relative w-44 sm:w-56">
          <Search class="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/55" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索城市 / 区县..."
            class="w-full rounded-xl border border-white/22 bg-slate-950/25 py-1.5 pr-8 pl-8 text-xs text-white placeholder-white/50 outline-none transition focus:border-sky-300/70 focus:bg-slate-950/35"
            @focus="showDropdown = true"
          />
          <Loader2
            v-if="searching"
            class="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-white/65"
          />

          <div
            v-if="showDropdown && (searchResults.length > 0 || config.location)"
            class="absolute top-full right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-2xl border border-white/18 bg-slate-900/92 p-1.5 shadow-2xl backdrop-blur-xl"
          >
            <button
              v-if="config.location"
              type="button"
              class="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-sky-300 transition hover:bg-white/10"
              @click="resetAutoLocation"
            >
              <Navigation class="h-3.5 w-3.5" />
              <span>恢复边缘自动定位</span>
            </button>
            <button
              v-for="(loc, idx) in searchResults"
              :key="`${loc.latitude}-${loc.longitude}-${idx}`"
              type="button"
              class="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-white/90 transition hover:bg-white/12"
              @click="pickLocation(loc)"
            >
              <span class="truncate font-medium">{{ loc.name }}</span>
              <span class="shrink-0 text-[11px] text-white/55">
                {{ [loc.admin1, loc.country].filter(Boolean).join(', ') }}
              </span>
            </button>
          </div>
        </div>

        <button
          v-if="canEdit"
          type="button"
          class="rounded-xl border border-white/22 bg-slate-950/22 px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-slate-950/32"
          title="切换摄氏/华氏"
          @click="toggleUnit"
        >
          °{{ unit }}
        </button>

        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-xl border border-white/22 bg-slate-950/22 text-white/85 transition hover:bg-slate-950/32"
          title="刷新天气"
          :disabled="entry.loading"
          @click="refreshNow"
        >
          <RefreshCw class="h-3.5 w-3.5" :class="entry.loading ? 'animate-spin' : ''" />
        </button>

        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950/22 text-white/80 transition hover:bg-slate-950/35 hover:text-white"
          aria-label="关闭天气弹窗"
          @click="close"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </header>

    <!-- 主内容滚动区 -->
    <div class="relative z-10 min-h-0 flex-1 space-y-5 overflow-y-auto p-5" @click="showDropdown = false">
      <div v-if="!weather" class="flex flex-col items-center justify-center gap-3 py-16 text-white/75">
        <Loader2 v-if="entry.loading" class="h-7 w-7 animate-spin" />
        <p class="text-sm">{{ entry.error || '正在加载实时天气...' }}</p>
      </div>

      <template v-else>
        <!-- 第一层：核心实况 + 生活指标 -->
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div class="flex flex-col justify-between rounded-2xl border border-white/14 bg-white/8 p-5 lg:col-span-5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="flex items-baseline gap-2">
                  <span class="text-6xl font-semibold tracking-tight">
                    {{ formatTemp(weather.current.temperature, unit) }}°
                  </span>
                  <span class="text-lg font-medium text-white/90">{{ codeInfo.label }}</span>
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/80">
                  <span class="rounded-full border px-2.5 py-0.5 text-[11px] font-medium" :class="aqiInfo.badgeClass">
                    空气质量 {{ aqiInfo.label }}{{ weather.aqi ? ` · AQI ${weather.aqi.usAqi}` : '' }}
                  </span>
                  <span>
                    {{ describeWindDirection(weather.current.windDirection) }} {{ weather.current.windSpeed }} km/h
                  </span>
                </div>
              </div>
              <WeatherIcon
                :code="weather.current.weatherCode"
                :is-day="weather.current.isDay"
                size-class="h-14 w-14 shrink-0"
              />
            </div>

            <p class="mt-4 rounded-xl bg-white/8 px-3 py-2 text-xs leading-relaxed text-white/80">
              {{ codeInfo.advice }}
            </p>
          </div>

          <!-- 6 项气象指标网格 -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Thermometer class="h-3.5 w-3.5 text-amber-300" />
                <span>体感温度</span>
              </div>
              <div class="mt-2 text-xl font-semibold">
                {{ formatTemp(weather.current.apparentTemperature, unit) }}°{{ unit }}
              </div>
              <div v-if="todayDaily" class="mt-1 text-[11px] text-white/60">
                今日 {{ formatTemp(todayDaily.tempMin, unit) }}° ~ {{ formatTemp(todayDaily.tempMax, unit) }}°
              </div>
            </div>

            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Droplets class="h-3.5 w-3.5 text-sky-300" />
                <span>相对湿度</span>
              </div>
              <div class="mt-2 text-xl font-semibold">{{ weather.current.humidity }}%</div>
              <div class="mt-1 text-[11px] text-white/60">
                {{ weather.current.humidity > 70 ? '空气偏湿润' : weather.current.humidity < 35 ? '空气偏干燥' : '湿度较舒适' }}
              </div>
            </div>

            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Compass class="h-3.5 w-3.5 text-emerald-300" />
                <span>风向风速</span>
              </div>
              <div class="mt-2 text-xl font-semibold">{{ weather.current.windSpeed }} km/h</div>
              <div class="mt-1 text-[11px] text-white/60">
                {{ describeWindDirection(weather.current.windDirection) }}
              </div>
            </div>

            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Gauge class="h-3.5 w-3.5 text-indigo-300" />
                <span>大气压强</span>
              </div>
              <div class="mt-2 text-xl font-semibold">{{ weather.current.pressure }} hPa</div>
              <div class="mt-1 text-[11px] text-white/60">标准气压参考 1013</div>
            </div>

            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Umbrella class="h-3.5 w-3.5 text-cyan-300" />
                <span>降水量</span>
              </div>
              <div class="mt-2 text-xl font-semibold">{{ weather.current.precipitation }} mm</div>
              <div v-if="todayDaily" class="mt-1 text-[11px] text-white/60">
                今日降水概率 {{ todayDaily.precipitationProbabilityMax }}%
              </div>
            </div>

            <div class="rounded-2xl border border-white/12 bg-white/8 p-3.5">
              <div class="flex items-center gap-1.5 text-[11px] text-white/60">
                <Sunrise class="h-3.5 w-3.5 text-orange-300" />
                <span>日出 / 日落</span>
              </div>
              <div class="mt-2 text-base font-semibold">
                {{ todayDaily?.sunrise?.slice(11, 16) || '--:--' }} / {{ todayDaily?.sunset?.slice(11, 16) || '--:--' }}
              </div>
              <div v-if="weather.aqi?.pm25 !== undefined" class="mt-1 text-[11px] text-white/60">
                PM2.5 {{ weather.aqi.pm25 }} μg/m³
              </div>
            </div>
          </div>
        </div>

        <!-- 第二层：24小时温度趋势折线图 -->
        <section v-if="hourlyChart" class="rounded-2xl border border-white/14 bg-white/8 p-4">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-xs font-semibold tracking-wide text-white/90">24 小时气温趋势</h3>
            <span class="text-[11px] text-white/55">每 3 小时节点标注（°{{ unit }}）</span>
          </div>
          <div class="w-full overflow-x-auto">
            <svg
              :viewBox="`0 0 ${hourlyChart.width} ${hourlyChart.height}`"
              class="h-36 w-full min-w-[560px]"
              role="img"
              aria-label="24小时气温变化曲线"
            >
              <defs>
                <linearGradient id="weather-temp-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42" />
                  <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              <path :d="hourlyChart.areaPath" fill="url(#weather-temp-area)" />
              <path
                :d="hourlyChart.linePath"
                fill="none"
                stroke="#7dd3fc"
                stroke-width="2.5"
                stroke-linecap="round"
              />

              <template v-for="(pt, idx) in hourlyChart.points" :key="idx">
                <g v-if="pt.showLabel">
                  <circle :cx="pt.x" :cy="pt.y" r="3.5" fill="#ffffff" stroke="#0284c7" stroke-width="2" />
                  <text
                    :x="pt.x"
                    :y="pt.y - 11"
                    text-anchor="middle"
                    fill="#ffffff"
                    font-size="11"
                    font-weight="600"
                  >
                    {{ pt.temp }}°
                  </text>
                  <text
                    :x="pt.x"
                    :y="hourlyChart.height - 10"
                    text-anchor="middle"
                    fill="rgba(255,255,255,0.65)"
                    font-size="10.5"
                  >
                    {{ pt.hourLabel }}
                  </text>
                </g>
              </template>
            </svg>
          </div>
        </section>

        <!-- 第三层：7 日天气预报 -->
        <section class="rounded-2xl border border-white/14 bg-white/8 p-4">
          <h3 class="mb-3 text-xs font-semibold tracking-wide text-white/90">未来 7 日天气预报</h3>
          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            <div
              v-for="(day, idx) in weather.daily"
              :key="day.date"
              class="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/6 p-3 text-center transition hover:bg-white/12"
            >
              <div class="text-xs font-medium">{{ formatShortWeekday(day.date, idx) }}</div>
              <div class="text-[10px] text-white/55">{{ day.date.slice(5) }}</div>
              <WeatherIcon :code="day.weatherCode" :is-day="true" size-class="h-7 w-7" />
              <div class="text-[11px] text-white/85">{{ describeWeatherCode(day.weatherCode, true).label }}</div>
              <div class="w-full space-y-1">
                <div class="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    class="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-300 via-amber-300 to-orange-400"
                    :style="getTempBarStyle(day.tempMin, day.tempMax)"
                  />
                </div>
                <div class="flex items-center justify-between text-[11px]">
                  <span class="text-white/65">{{ formatTemp(day.tempMin, unit) }}°</span>
                  <span class="font-semibold">{{ formatTemp(day.tempMax, unit) }}°</span>
                </div>
              </div>
              <div v-if="day.precipitationProbabilityMax > 0" class="text-[10px] text-sky-300">
                降水 {{ day.precipitationProbabilityMax }}%
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
