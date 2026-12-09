<script setup lang="ts">
import { onMounted, onUnmounted, type Component } from 'vue'
import {
  ArrowRightLeft,
  CloudUpload,
  Columns2,
  Copy,
  ExternalLink,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Leaf,
  Lock,
  Pencil,
  Plus,
  Search,
  Settings,
  Sliders,
  Square,
  Trash2,
} from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'

const ui = useUiStore()

const MENU_ICONS: Record<string, Component> = {
  ArrowRightLeft,
  CloudUpload,
  Columns2,
  Copy,
  ExternalLink,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Image: ImageIcon,
  LayoutGrid,
  Leaf,
  Lock,
  Pencil,
  Plus,
  Search,
  Settings,
  Sliders,
  Square,
  Trash2,
}

function close() {
  ui.closeContextMenu()
}

onMounted(() => {
  window.addEventListener('click', close)
  window.addEventListener('scroll', close, true)
})

onUnmounted(() => {
  window.removeEventListener('click', close)
  window.removeEventListener('scroll', close, true)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="ui.contextMenu.visible"
      class="glass-panel fixed z-[100] min-w-[208px] rounded-2xl p-1.5 text-sm shadow-[0_14px_40px_rgba(0,0,0,0.32)]"
      :style="{ left: `${ui.contextMenu.x}px`, top: `${ui.contextMenu.y}px` }"
      @click.stop
      @contextmenu.prevent
    >
      <template v-for="(item, idx) in ui.contextMenu.items" :key="idx">
        <div v-if="item.divider" class="ui-border my-1 border-t" />
        <button
          v-else
          type="button"
          :disabled="item.disabled"
          class="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left text-[13px] transition disabled:cursor-not-allowed disabled:opacity-40"
          :class="
            item.danger
              ? 'text-rose-500 hover:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25'
              : 'ui-btn-secondary bg-transparent'
          "
          @click="item.action?.(); ui.closeContextMenu()"
        >
          <span class="flex items-center gap-2 truncate">
            <component
              :is="item.icon ? MENU_ICONS[item.icon] : undefined"
              v-if="item.icon && MENU_ICONS[item.icon]"
              class="h-3.5 w-3.5 shrink-0 opacity-80"
            />
            <span class="truncate">{{ item.label }}</span>
          </span>
          <span v-if="item.shortcut" class="ui-text-muted shrink-0 text-[11px]">
            {{ item.shortcut }}
          </span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
