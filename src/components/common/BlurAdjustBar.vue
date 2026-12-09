<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

const ui = useUiStore()
const workspace = useWorkspaceStore()

function updateBlur(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.blur = value
  }, true)
}

function updateMask(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.maskOpacity = value
  }, true)
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showWallpaperAdjustBar"
      class="glass-panel fixed bottom-6 left-1/2 z-50 flex w-[92vw] max-w-lg -translate-x-1/2 flex-wrap items-center gap-4 rounded-2xl px-5 py-3.5 text-white shadow-2xl"
    >
      <label class="flex flex-1 items-center gap-2 text-xs">
        <span class="shrink-0 text-white/80">模糊度 {{ workspace.settings.wallpaper.blur }}px</span>
        <input
          type="range"
          min="0"
          max="40"
          :value="workspace.settings.wallpaper.blur"
          class="w-full accent-indigo-400"
          @input="updateBlur"
        />
      </label>

      <label class="flex flex-1 items-center gap-2 text-xs">
        <span class="shrink-0 text-white/80">遮罩 {{ workspace.settings.wallpaper.maskOpacity }}%</span>
        <input
          type="range"
          min="0"
          max="90"
          :value="workspace.settings.wallpaper.maskOpacity"
          class="w-full accent-indigo-400"
          @input="updateMask"
        />
      </label>

      <button
        type="button"
        class="flex items-center gap-1 rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
        @click="ui.showWallpaperAdjustBar = false"
      >
        <Check class="h-3.5 w-3.5" />
        完成
      </button>
    </div>
  </Transition>
</template>
