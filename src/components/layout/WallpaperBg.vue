<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { DEFAULT_WALLPAPER_GRADIENT } from '@shared/schema'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'
import { resolveLocalWallpaperObjectUrl } from '@/utils/localMedia'

const workspace = useWorkspaceStore()
const dailyBingUrl = ref<string>('')
const localObjectUrl = ref<string>('')

const wallpaper = computed(() => workspace.settings.wallpaper)

async function ensureDailyBing() {
  if (wallpaper.value.mode !== 'bing') return
  if (wallpaper.value.value && !wallpaper.value.bingAutoUpdate) {
    dailyBingUrl.value = wallpaper.value.value
    return
  }
  if (dailyBingUrl.value && wallpaper.value.value === dailyBingUrl.value) {
    return
  }
  try {
    const res = await api.getBingWallpapers()
    const nextUrl = res.items[0]?.url
    if (nextUrl) {
      dailyBingUrl.value = nextUrl
      if (
        wallpaper.value.mode === 'bing' &&
        wallpaper.value.bingAutoUpdate &&
        wallpaper.value.value !== nextUrl
      ) {
        workspace.updateSettings((s) => {
          s.wallpaper.value = nextUrl
        })
      }
    }
  } catch {
    // 保留已有壁纸或渐变兜底
  }
}

async function ensureLocalWallpaper() {
  if (wallpaper.value.mode !== 'local') {
    localObjectUrl.value = ''
    return
  }
  if (!wallpaper.value.value) {
    localObjectUrl.value = ''
    return
  }
  try {
    const url = await resolveLocalWallpaperObjectUrl(wallpaper.value.value)
    localObjectUrl.value = url || ''
  } catch {
    localObjectUrl.value = ''
  }
}

onMounted(() => {
  void ensureDailyBing()
  void ensureLocalWallpaper()
})

watch(
  () => [wallpaper.value.mode, wallpaper.value.bingAutoUpdate, wallpaper.value.value],
  () => {
    void ensureDailyBing()
    void ensureLocalWallpaper()
  },
)

const imageUrl = computed(() => {
  if (wallpaper.value.mode === 'bing') {
    return dailyBingUrl.value || wallpaper.value.value
  }
  if (wallpaper.value.mode === 'local') {
    return localObjectUrl.value
  }
  if (wallpaper.value.mode === 'url') {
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
      : DEFAULT_WALLPAPER_GRADIENT,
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
