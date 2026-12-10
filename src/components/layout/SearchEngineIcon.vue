<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { buildIconProxyUrl } from '@shared/icon'
import type { SearchEngine } from '@shared/schema'
import { isExtensionRuntime } from '@/utils/extension'
import {
  getCachedExtensionIconSync,
  isIconProxyPath,
  resolveExtensionIconSrc,
} from '@/utils/extensionIcon'

const props = defineProps<{
  engine: SearchEngine
  size?: number
}>()

const px = computed(() => props.size ?? 20)

const knownBrand = computed<'google' | 'bing' | 'baidu' | 'github' | 'metaso' | null>(() => {
  const id = props.engine.id.toLowerCase()
  const tpl = props.engine.urlTemplate.toLowerCase()
  if (id === 'google' || tpl.includes('google.com')) return 'google'
  if (id === 'bing' || tpl.includes('bing.com')) return 'bing'
  if (id === 'baidu' || tpl.includes('baidu.com')) return 'baidu'
  if (id === 'github' || tpl.includes('github.com')) return 'github'
  if (id === 'metaso' || tpl.includes('metaso.cn')) return 'metaso'
  return null
})

const customIconUrl = computed(() => {
  if (knownBrand.value) return ''
  return buildIconProxyUrl(props.engine.urlTemplate.replace('%s', ''))
})

const imgFailed = ref(false)
const displayIconUrl = ref('')
let resolveSeq = 0

watch(
  customIconUrl,
  (nextUrl) => {
    const seq = ++resolveSeq
    imgFailed.value = false
    if (!nextUrl) {
      displayIconUrl.value = ''
      return
    }
    if (!isExtensionRuntime() || !isIconProxyPath(nextUrl)) {
      displayIconUrl.value = nextUrl
      return
    }
    const syncHit = getCachedExtensionIconSync(nextUrl)
    if (syncHit.hit) {
      displayIconUrl.value = syncHit.url || ''
      if (!syncHit.url) imgFailed.value = true
      return
    }
    displayIconUrl.value = ''
    void resolveExtensionIconSrc(nextUrl).then(({ url }) => {
      if (seq !== resolveSeq) return
      if (url) {
        displayIconUrl.value = url
      } else {
        imgFailed.value = true
      }
    })
  },
  { immediate: true },
)
</script>

<template>
  <!-- Google 四色官方 G -->
  <svg
    v-if="knownBrand === 'google'"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="none"
    class="shrink-0"
    aria-hidden="true"
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18a11.01 11.01 0 0 0 0 9.86l3.66-2.84Z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      fill="#EA4335"
    />
  </svg>

  <!-- Microsoft Bing 官方现代蓝青图标 -->
  <svg
    v-else-if="knownBrand === 'bing'"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="none"
    class="shrink-0"
    aria-hidden="true"
  >
    <path
      d="M5.1 2.2 9.4 3.7v12.8l5.8-3.4-2.8-1.3-1.8-4.3 8.3 2.9v4.4L9.4 21.8 5.1 19.3V2.2Z"
      fill="#008373"
    />
    <path
      d="M9.4 16.5 18.9 10.4v4.4L9.4 21.8v-5.3Z"
      fill="#00B8D9"
    />
    <path
      d="M10.6 7.5 18.9 10.4 15.2 13.1l-2.8-1.3-1.8-4.3Z"
      fill="#00A4EF"
    />
  </svg>

  <!-- 百度官方蓝熊掌 -->
  <svg
    v-else-if="knownBrand === 'baidu'"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="none"
    class="shrink-0"
    aria-hidden="true"
  >
    <ellipse cx="6.2" cy="9.6" rx="2.1" ry="2.8" transform="rotate(-14 6.2 9.6)" fill="#2932E1" />
    <ellipse cx="10.2" cy="6.2" rx="2.1" ry="2.8" transform="rotate(-5 10.2 6.2)" fill="#2932E1" />
    <ellipse cx="14.6" cy="6.4" rx="2.1" ry="2.8" transform="rotate(8 14.6 6.4)" fill="#2932E1" />
    <ellipse cx="18.2" cy="10.1" rx="2.1" ry="2.8" transform="rotate(18 18.2 10.1)" fill="#2932E1" />
    <path
      d="M16.9 14.3c-.9-1.1-1.6-2.4-3-3.1-1.2-.6-3.1-.5-4.3.3-1.1.8-1.7 2-2.6 3-1.1 1.2-2.1 2.4-1.5 4.1.6 1.5 2.1 2.2 3.7 2.1 1.2-.1 2.1-.5 3.1-.5 1 0 2 .5 3.2.5 1.7.1 3.3-.8 3.6-2.5.3-1.6-.9-2.7-2.2-3.9Z"
      fill="#2932E1"
    />
  </svg>

  <!-- GitHub Octocat -->
  <svg
    v-else-if="knownBrand === 'github'"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="currentColor"
    class="shrink-0"
    aria-hidden="true"
  >
    <path
      fill-rule="evenodd"
      clip-rule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
    />
  </svg>

  <!-- 秘塔 AI 星芒图标 -->
  <svg
    v-else-if="knownBrand === 'metaso'"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="none"
    class="shrink-0"
    aria-hidden="true"
  >
    <rect width="24" height="24" rx="6" fill="#6D28D9" />
    <path
      d="M12 4.5 13.85 9.65 19 11.5l-5.15 1.85L12 18.5l-1.85-5.15L5 11.5l5.15-1.85L12 4.5Z"
      fill="#FFFFFF"
    />
  </svg>

  <!-- 自定义搜索引擎：优先托管站点图标 -->
  <img
    v-else-if="displayIconUrl && !imgFailed"
    :src="displayIconUrl"
    :alt="engine.name"
    :width="px"
    :height="px"
    draggable="false"
    class="shrink-0 rounded object-contain"
    :style="{ width: `${px}px`, height: `${px}px` }"
    @error="imgFailed = true"
  />

  <!-- 兜底纯色缩写 -->
  <span
    v-else
    class="flex shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
    :style="{
      width: `${px}px`,
      height: `${px}px`,
      backgroundColor: engine.color || 'var(--accent-color)',
    }"
  >
    {{ engine.shortLabel || engine.name.slice(0, 1) }}
  </span>
</template>
