<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'

const workspace = useWorkspaceStore()
const dailyBingUrl = ref<string>('')

const wallpaper = computed(() => workspace.settings.wallpaper)

async function ensureDailyBing() {
  if (wallpaper.value.mode !== 'bing') return
  if (wallpaper.value.value && !wallpaper.value.bingAutoUpdate) {
    dailyBingUrl.value = wallpaper.value.value
    return
  }
  try {
    const res = await api.getBingWallpapers()
    if (res.items[0]?.url) {
      dailyBingUrl.value = res.items[0].url
    }
  } catch {
    // 保留已有壁纸或渐变兜底
  }
}

onMounted(() => {
  void ensureDailyBing()
})

watch(
  () => [wallpaper.value.mode, wallpaper.value.bingAutoUpdate, wallpaper.value.value],
  () => {
    void ensureDailyBing()
  },
)

const imageUrl = computed(() => {
  if (wallpaper.value.mode === 'bing') {
    return dailyBingUrl.value || wallpaper.value.value
  }
  if (wallpaper.value.mode === 'url' || wallpaper.value.mode === 'r2') {
    return wallpaper.value.value
  }
  return ''
})

const backgroundStyle = computed(() => {
  const blurPx = wallpaper.value.blur
  const scale = blurPx > 0 ? 1.06 : 1

  if (wallpaper.value.mode === 'gradient' || wallpaper.value.mode === 'solid') {
    return {
      background: wallpaper.value.value,
      filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
      transform: `scale(${scale})`,
    }
  }

  return {
    backgroundImage: imageUrl.value
      ? `url("${imageUrl.value}")`
      : 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
    transform: `scale(${scale})`,
  }
})

const maskStyle = computed(() => ({
  backgroundColor: `rgba(0, 0, 0, ${wallpaper.value.maskOpacity / 100})`,
}))
</script>

<template>
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-slate-950">
    <div
      class="absolute inset-0 transition-all duration-500 ease-out"
      :style="backgroundStyle"
    />
    <div class="absolute inset-0 transition-colors duration-300" :style="maskStyle" />
  </div>
</template>
