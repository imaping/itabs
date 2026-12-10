<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Blocks, Image as ImageIcon, Plus, Settings } from 'lucide-vue-next'
import { getBuiltinShortcut } from '@shared/builtinLinks'
import { resolveIconImageSrc } from '@shared/icon'
import { ICON_BG_PALETTE } from '@shared/presets'
import type { LinkIconConfig } from '@shared/schema'
import { getIconStatus, markIconError, markIconLoaded } from '@/utils/iconCache'
import { isExtensionRuntime } from '@/utils/extension'
import {
  getCachedExtensionIconSync,
  isIconProxyPath,
  resolveExtensionIconSrc,
} from '@/utils/extensionIcon'

const props = defineProps<{
  icon: LinkIconConfig
  title: string
  url?: string
  sizePx?: number
  radiusPx?: number
  compact?: boolean
  /** 大图卡场景：与卡片底色同色时不显示独立投影 */
  flat?: boolean
}>()

const builtinShortcut = computed(() => {
  if (props.icon.mode === 'upload' || props.icon.mode === 'text') return undefined
  return getBuiltinShortcut(props.url)
})

const resolvedSrc = computed(() => {
  if (builtinShortcut.value) return undefined
  return resolveIconImageSrc(props.icon, props.url)
})

// 仅在真实触发加载失败（或会话内已确认失败）时才降级为文字图标，加载中绝不先显示文字图标
const imgFailed = ref(Boolean(resolvedSrc.value && getIconStatus(resolvedSrc.value) === 'error'))
const displaySrc = ref<string | undefined>(undefined)
let resolveSeq = 0

watch(
  [resolvedSrc, () => props.url],
  ([nextSrc, siteUrl]) => {
    const seq = ++resolveSeq
    imgFailed.value = Boolean(nextSrc && getIconStatus(nextSrc) === 'error')

    if (!nextSrc || imgFailed.value) {
      displaySrc.value = undefined
      return
    }

    if (!isExtensionRuntime() || !isIconProxyPath(nextSrc)) {
      displaySrc.value = nextSrc
      return
    }

    const syncHit = getCachedExtensionIconSync(nextSrc, siteUrl)
    if (syncHit.hit) {
      if (syncHit.url) {
        displaySrc.value = syncHit.url
      } else {
        displaySrc.value = undefined
        markIconError(nextSrc)
        imgFailed.value = true
      }
      return
    }

    displaySrc.value = undefined
    void resolveExtensionIconSrc(nextSrc, { fallbackSiteUrl: siteUrl }).then(({ url }) => {
      if (seq !== resolveSeq) return
      if (url) {
        displaySrc.value = url
      } else {
        markIconError(nextSrc)
        imgFailed.value = true
      }
    })
  },
  { immediate: true },
)

const isTextMode = computed(() => {
  if (builtinShortcut.value) return false
  return props.icon.mode === 'text' || !resolvedSrc.value || imgFailed.value
})

const displayText = computed(() => {
  if (props.icon.text?.trim()) return props.icon.text.trim().slice(0, 4)
  const clean = props.title.trim()
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 2)
  return clean.slice(0, 3).toUpperCase() || 'W'
})

const textWeight = computed(() => {
  let weight = 0
  for (const ch of displayText.value) {
    weight += ch.charCodeAt(0) > 255 ? 2 : 1
  }
  return weight
})

// 大尺寸图标（1x2 / 2x2 / 4x2 大图卡）按比例放大文字，避免缩成一个小点
const textInlineStyle = computed(() => {
  const px = props.sizePx
  if (!px || px < 72) return undefined
  const ratio = textWeight.value >= 6 ? 0.28 : textWeight.value >= 4 ? 0.32 : 0.38
  return { fontSize: `${Math.round(px * ratio)}px` }
})

const textSizeClass = computed(() => {
  if (props.compact) {
    return textWeight.value >= 5 ? 'text-[8px]' : 'text-[9px]'
  }
  if (textWeight.value >= 6) return 'text-[11px]'
  if (textWeight.value >= 4) return 'text-xs'
  return 'text-base'
})

function isLightOrTransparentBg(color?: string): boolean {
  if (!color) return true
  const c = color.trim().toLowerCase()
  return c === 'transparent' || c === '#fff' || c === '#ffffff' || c.startsWith('rgba(255, 255, 255')
}

function pickFallbackColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return ICON_BG_PALETTE[hash % ICON_BG_PALETTE.length]
}

const resolvedBgColor = computed(() => {
  const configured = props.icon.bgColor?.trim()
  if (builtinShortcut.value) {
    return configured || builtinShortcut.value.bgColor
  }
  if (!isTextMode.value) {
    // 图片模式共用 bgColor（对齐 go.itab.link 的 --icon-bg-color），缺省为干净白底
    return configured || '#ffffff'
  }
  // 文字模式下：若用户主动选了纯色文字且设为白底，自动配深色文字；若为图片失败自动降级，避免白底白字
  if (imgFailed.value && isLightOrTransparentBg(configured)) {
    return pickFallbackColor(props.title || props.url || 'site')
  }
  return configured || pickFallbackColor(props.title || props.url || 'site')
})

const resolvedTextColor = computed(() => {
  if (props.icon.textColor?.trim() && !isLightOrTransparentBg(resolvedBgColor.value)) {
    return props.icon.textColor
  }
  if (isLightOrTransparentBg(resolvedBgColor.value)) {
    return '#1e293b'
  }
  return props.icon.textColor || '#ffffff'
})

// 对齐 go.itab.link：<img> 始终 100% 满框无多余 padding；用户上传图用 cover 铺满，托管站点图标用 contain 既满幅又不裁断非方形 Logo
const imageFitClass = computed(() => {
  if (props.icon.mode === 'upload') {
    return 'object-cover'
  }
  return 'object-contain'
})

const boxStyle = computed(() => ({
  width: props.sizePx ? `${props.sizePx}px` : '100%',
  height: props.sizePx ? `${props.sizePx}px` : '100%',
  borderRadius: props.radiusPx !== undefined ? `${props.radiusPx}px` : '16px',
  backgroundColor: resolvedBgColor.value,
  color: resolvedTextColor.value,
}))

function handleLoad() {
  markIconLoaded(resolvedSrc.value)
}

function handleError() {
  markIconError(resolvedSrc.value)
  imgFailed.value = true
}
</script>

<template>
  <div
    class="relative flex shrink-0 items-center justify-center overflow-hidden"
    :class="flat ? '' : 'shadow-md'"
    :style="boxStyle"
  >
    <!-- 内置功能快捷图标（itab://add、itab://store、itab://settings、itab://wallpaper） -->
    <template v-if="builtinShortcut">
      <!-- 对齐 go.itab.link add.svg：白底 + 居中 #0092fb 蓝色圆形加号 -->
      <div
        v-if="builtinShortcut.key === 'add'"
        class="flex h-[54%] w-[54%] items-center justify-center rounded-full bg-[#0092fb] text-white"
      >
        <Plus class="h-[62%] w-[62%] stroke-[2.8]" />
      </div>
      <Blocks
        v-else-if="builtinShortcut.key === 'store'"
        class="h-[50%] w-[50%] text-white"
      />
      <Settings
        v-else-if="builtinShortcut.key === 'settings'"
        class="h-[52%] w-[52%] text-slate-600"
      />
      <ImageIcon
        v-else-if="builtinShortcut.key === 'wallpaper'"
        class="h-[50%] w-[50%] text-white"
      />
    </template>

    <!-- 仅纯文字模式或图片真实加载失败降级时才渲染文字图标 -->
    <span
      v-else-if="isTextMode"
      class="whitespace-nowrap px-1 font-bold tracking-tight select-none"
      :class="textSizeClass"
      :style="textInlineStyle"
    >
      {{ displayText }}
    </span>

    <!-- 图片模式直接 100% 满框渲染可见 <img>，加载前由容器背景色承接 -->
    <img
      v-else-if="displaySrc"
      :src="displaySrc"
      :alt="title"
      draggable="false"
      decoding="async"
      class="pointer-events-none block h-full w-full select-none"
      :class="imageFitClass"
      @load="handleLoad"
      @error="handleError"
    />
  </div>
</template>
