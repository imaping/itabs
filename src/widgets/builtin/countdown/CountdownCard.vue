<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CalendarHeart, Pin } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  COUNTDOWN_THEMES,
  sortCountdowns,
  type CountdownWidgetConfig,
} from './countdownUtils'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: CountdownWidgetConfig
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

const themeInfo = computed(() => COUNTDOWN_THEMES[props.config.theme] || COUNTDOWN_THEMES['lunar-night'])
const sortedList = computed(() => sortCountdowns(props.config.events || [], now.value))
const primary = computed(() => sortedList.value[0] || null)
const topThree = computed(() => sortedList.value.slice(0, 3))
const secondaryFour = computed(() => sortedList.value.slice(1, 5))
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col justify-between overflow-hidden border border-white/18 text-white"
    :style="{ background: themeInfo.background }"
  >
    <!-- 星空月球装饰（lunar-night 主题专属，复刻 go.itab.link 纪念日卡片氛围） -->
    <template v-if="themeInfo.hasMoon">
      <div
        class="pointer-events-none absolute -top-5 -right-5 h-20 w-20 rounded-full bg-gradient-to-br from-slate-200/35 via-slate-400/20 to-transparent shadow-[0_0_28px_rgba(226,232,240,0.22)]"
      />
      <div class="pointer-events-none absolute top-4 left-6 h-1 w-1 rounded-full bg-white/55" />
      <div class="pointer-events-none absolute right-14 bottom-5 h-1 w-1 rounded-full bg-white/40" />
      <div class="pointer-events-none absolute bottom-10 left-1/3 h-0.5 w-0.5 rounded-full bg-white/50" />
    </template>

    <!-- 空状态 -->
    <div
      v-if="!primary"
      class="relative z-10 flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-white/75"
    >
      <CalendarHeart class="h-5 w-5" />
      <span v-if="size !== '1x1'" class="text-xs">点击添加倒数日</span>
    </div>

    <!-- 1x1 聚焦首条事件 -->
    <div
      v-else-if="size === '1x1'"
      class="relative z-10 flex h-full w-full flex-col items-center justify-center px-1.5 text-center"
    >
      <span class="max-w-full truncate text-[9px] text-white/75">{{ primary.event.title }}</span>
      <span class="mt-0.5 text-xl font-bold leading-none tracking-tight">{{ primary.absDays }}</span>
      <span class="mt-0.5 text-[9px] text-white/65">
        {{ primary.status === 'today' ? '今天' : primary.status === 'upcoming' ? '天后' : '天前' }}
      </span>
    </div>

    <!-- 2x1 横向聚焦卡片 -->
    <div
      v-else-if="size === '2x1'"
      class="relative z-10 flex h-full w-full items-center justify-between gap-2 px-3.5"
    >
      <div class="min-w-0">
        <div class="flex items-center gap-1 text-xs font-semibold">
          <Pin v-if="primary.event.pinned" class="h-3 w-3 shrink-0 text-amber-300" />
          <span class="truncate">{{ primary.event.title }}</span>
        </div>
        <div class="mt-0.5 text-[10px] text-white/65">{{ primary.effectiveIso }}</div>
      </div>
      <div class="flex shrink-0 items-baseline gap-1 text-right">
        <span class="text-[10px] text-white/70">{{ primary.statusLabel }}</span>
        <span class="text-2xl font-bold leading-none">{{ primary.absDays }}</span>
        <span class="text-[10px] text-white/75">天</span>
      </div>
    </div>

    <!-- 1x2 竖版聚焦卡片 -->
    <div
      v-else-if="size === '1x2'"
      class="relative z-10 flex h-full w-full flex-col items-center justify-between px-1.5 py-3 text-center"
    >
      <span class="line-clamp-2 text-[11px] font-medium leading-tight text-white/90">
        {{ primary.event.title }}
      </span>
      <div class="flex flex-col items-center">
        <span class="text-[10px] text-white/65">{{ primary.statusLabel }}</span>
        <span class="mt-0.5 text-3xl font-bold leading-none">{{ primary.absDays }}</span>
        <span class="mt-0.5 text-[10px] text-white/75">天</span>
      </div>
      <span class="text-[9px] text-white/60">{{ primary.effectiveIso.slice(5) }}</span>
    </div>

    <!-- 2x2 纪念日卡片：单事件独立卡 vs 多事件 3 行列表（复刻 go.itab.link） -->
    <div
      v-else-if="size === '2x2'"
      class="relative z-10 flex h-full w-full flex-col justify-between p-3.5"
    >
      <!-- 单事件独立聚焦 -->
      <template v-if="config.standalone || topThree.length === 1">
        <div class="flex items-center justify-between gap-1 text-xs text-white/85">
          <span class="truncate font-semibold">{{ primary.event.title }}</span>
          <span class="shrink-0 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px]">
            {{ primary.statusLabel }}
          </span>
        </div>
        <div class="my-auto flex items-baseline gap-1">
          <span class="text-4xl font-bold tracking-tight">{{ primary.absDays }}</span>
          <span class="text-xs text-white/80">天</span>
        </div>
        <div class="text-[11px] text-white/65">目标日 {{ primary.effectiveIso }}</div>
      </template>

      <!-- 多事件列表（最多 3 条） -->
      <template v-else>
        <div class="flex items-center justify-between text-[11px] text-white/65">
          <span>倒数日</span>
          <span>{{ sortedList.length }} 项</span>
        </div>
        <div class="my-auto space-y-2">
          <div
            v-for="row in topThree"
            :key="row.event.id"
            class="flex items-baseline justify-between gap-2"
          >
            <div class="flex min-w-0 items-center gap-1.5">
              <span
                class="h-1.5 w-1.5 shrink-0 rounded-full"
                :class="row.event.pinned ? 'bg-amber-300' : 'bg-white/45'"
              />
              <span class="truncate text-xs font-medium text-white/90">{{ row.event.title }}</span>
            </div>
            <div class="shrink-0 whitespace-nowrap">
              <span class="text-base font-bold leading-none">{{ row.absDays }}</span>
              <span class="ml-0.5 text-[10px] text-white/70">
                {{ row.status === 'past' ? '天前' : '天' }}
              </span>
            </div>
          </div>
        </div>
        <div class="text-[10px] text-white/55">
          最近：{{ primary.effectiveIso }}
        </div>
      </template>
    </div>

    <!-- 4x2 宽屏卡片：左侧置顶聚焦 + 右侧多条列表 -->
    <div
      v-else
      class="relative z-10 flex h-full w-full items-stretch p-3.5"
    >
      <div class="flex w-[46%] shrink-0 flex-col justify-between border-r border-white/14 pr-3.5">
        <div class="flex items-center gap-1.5 text-xs font-semibold text-white/90">
          <Pin v-if="primary.event.pinned" class="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span class="truncate">{{ primary.event.title }}</span>
        </div>
        <div class="flex items-baseline gap-1.5">
          <span class="text-4xl font-bold leading-none tracking-tight">{{ primary.absDays }}</span>
          <span class="text-xs text-white/80">{{ primary.status === 'past' ? '天前' : '天后' }}</span>
        </div>
        <div class="text-[11px] text-white/65">目标日 · {{ primary.effectiveIso }}</div>
      </div>

      <div class="flex min-w-0 flex-1 flex-col justify-center gap-2 pl-3.5">
        <template v-if="secondaryFour.length > 0">
          <div
            v-for="row in secondaryFour"
            :key="row.event.id"
            class="flex items-baseline justify-between gap-2 rounded-lg bg-white/6 px-2.5 py-1"
          >
            <span class="truncate text-xs text-white/88">{{ row.event.title }}</span>
            <span class="shrink-0 text-xs font-semibold">
              {{ row.absDays }}
              <span class="text-[10px] font-normal text-white/65">{{ row.status === 'past' ? '天前' : '天' }}</span>
            </span>
          </div>
        </template>
        <div v-else class="text-center text-xs text-white/60">
          点击卡片管理更多纪念日与倒数日
        </div>
      </div>
    </div>
  </div>
</template>
