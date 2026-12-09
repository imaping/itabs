<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CLOCK_FONTS } from '@shared/presets'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { formatLunarDate } from '@/utils/lunar'

const workspace = useWorkspaceStore()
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

const clockCfg = computed(() => workspace.settings.clock)

const timeText = computed(() => {
  let hours = now.value.getHours()
  if (!clockCfg.value.hour24) {
    hours = hours % 12 || 12
  }
  const hh = String(hours).padStart(2, '0')
  const mm = String(now.value.getMinutes()).padStart(2, '0')
  const ss = String(now.value.getSeconds()).padStart(2, '0')
  return clockCfg.value.showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`
})

const dateLine = computed(() => {
  const parts: string[] = []
  if (clockCfg.value.showDate) {
    parts.push(`${now.value.getMonth() + 1}月${now.value.getDate()}日`)
  }
  if (clockCfg.value.showWeekday) {
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
    parts.push(weekdays[now.value.getDay()])
  }
  if (clockCfg.value.showLunar) {
    const lunar = formatLunarDate(now.value)
    if (lunar) parts.push(lunar)
  }
  return parts.join('  ')
})

const fontFamilyCss = computed(() => {
  return CLOCK_FONTS.find((f) => f.id === clockCfg.value.fontFamily)?.css || CLOCK_FONTS[0].css
})
</script>

<template>
  <header
    v-if="clockCfg.show"
    class="relative z-20 flex flex-col items-center text-center text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
  >
    <button
      type="button"
      class="cursor-pointer rounded-2xl px-4 py-1 tracking-tight transition hover:scale-[1.02] active:scale-[0.98]"
      title="点击切换极简 / 导航模式"
      aria-label="点击切换极简或网址导航模式"
      :style="{
        fontSize: `${clockCfg.fontSize}px`,
        fontFamily: fontFamilyCss,
        fontWeight: clockCfg.bold ? 700 : 400,
        lineHeight: 1.05,
      }"
      @click.stop="workspace.toggleLayoutMode()"
    >
      {{ timeText }}
    </button>
    <p v-if="dateLine" class="mt-1.5 text-sm font-medium tracking-wide text-white/85">
      {{ dateLine }}
    </p>
  </header>
</template>
