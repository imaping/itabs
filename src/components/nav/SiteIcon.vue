<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { LinkIconConfig } from '@shared/schema'

const props = defineProps<{
  icon: LinkIconConfig
  title: string
  url?: string
  sizePx?: number
  radiusPx?: number
  compact?: boolean
}>()

const imgLoaded = ref(false)
const imgFailed = ref(false)

watch(
  () => [props.icon.mode, props.icon.src],
  () => {
    imgLoaded.value = false
    imgFailed.value = false
  },
)

const displayText = computed(() => {
  if (props.icon.text?.trim()) return props.icon.text.trim().slice(0, 4)
  const clean = props.title.trim()
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 2)
  return clean.slice(0, 3).toUpperCase() || 'W'
})

const shouldAttemptImage = computed(() => {
  return (props.icon.mode === 'favicon' || props.icon.mode === 'upload') && Boolean(props.icon.src) && !imgFailed.value
})

const imageReady = computed(() => shouldAttemptImage.value && imgLoaded.value)

const boxStyle = computed(() => ({
  width: props.sizePx ? `${props.sizePx}px` : '100%',
  height: props.sizePx ? `${props.sizePx}px` : '100%',
  borderRadius: props.radiusPx !== undefined ? `${props.radiusPx}px` : '16px',
  background: imageReady.value
    ? props.icon.mode === 'upload'
      ? 'transparent'
      : 'rgba(255, 255, 255, 0.94)'
    : props.icon.bgColor || '#4f46e5',
  color: props.icon.textColor || '#ffffff',
}))
</script>

<template>
  <div
    class="relative flex shrink-0 items-center justify-center overflow-hidden shadow-md transition-colors duration-200"
    :style="boxStyle"
  >
    <!-- 图片加载完成前或失败时始终展示纯色文字占位，杜绝空白白块 -->
    <span
      v-if="!imageReady"
      class="font-bold tracking-tight select-none"
      :class="compact ? 'text-[9px]' : displayText.length >= 3 ? 'text-xs' : 'text-base'"
    >
      {{ displayText }}
    </span>

    <img
      v-if="shouldAttemptImage"
      :src="icon.src"
      :alt="title"
      referrerpolicy="no-referrer"
      class="transition-opacity duration-200"
      :class="[
        icon.mode === 'upload'
          ? 'h-full w-full object-cover'
          : compact
            ? 'h-4/5 w-4/5 object-contain'
            : 'h-[62%] w-[62%] object-contain',
        imageReady ? 'opacity-100' : 'pointer-events-none absolute opacity-0',
      ]"
      @load="imgLoaded = true"
      @error="imgFailed = true; imgLoaded = false"
    />
  </div>
</template>
