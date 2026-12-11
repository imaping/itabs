<script setup lang="ts">
import { onMounted, onUnmounted, type Component } from 'vue'
import {
  ArrowDownUp,
  ArrowRightLeft,
  Blocks,
  Calendar,
  Clock,
  CloudSun,
  CloudUpload,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Leaf,
  ListTodo,
  Lock,
  LockOpen,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Ungroup,
  Utensils,
} from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'

const ui = useUiStore()

const MENU_ICONS: Record<string, Component> = {
  ArrowDownUp,
  ArrowRightLeft,
  Blocks,
  Calendar,
  Clock,
  CloudSun,
  CloudUpload,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Globe,
  Image: ImageIcon,
  LayoutGrid,
  Leaf,
  ListTodo,
  Lock,
  LockOpen,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Ungroup,
  Utensils,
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
      class="glass-panel fixed z-[100] min-w-[236px] rounded-2xl p-1.5 text-sm shadow-[0_14px_40px_rgba(0,0,0,0.32)]"
      :style="{ left: `${ui.contextMenu.x}px`, top: `${ui.contextMenu.y}px` }"
      @click.stop
      @contextmenu.prevent
    >
      <template v-for="(item, idx) in ui.contextMenu.items" :key="idx">
        <!-- 分割线 -->
        <div v-if="item.divider" class="ui-border my-1 border-t" />

        <!-- 横向紧凑布局切换药丸（仿 go.itab.link） -->
        <div v-else-if="item.layoutRow" class="px-2 py-1.5">
          <div class="ui-text-muted mb-1.5 flex items-center gap-1.5 text-[11px]">
            <LayoutGrid class="h-3.5 w-3.5" />
            <span>{{ item.label }}</span>
          </div>
          <div class="flex gap-1">
            <button
              v-for="opt in item.layoutRow.options"
              :key="opt.size"
              type="button"
              class="flex-1 rounded-lg px-1.5 py-1 text-center text-[11px] font-medium whitespace-nowrap transition"
              :class="item.layoutRow.active === opt.size ? 'ui-btn-accent shadow-sm' : 'ui-btn-secondary'"
              @click="opt.action(); ui.closeContextMenu()"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- 普通菜单项（支持右侧快捷键或行内快捷图标） -->
        <div
          v-else
          class="flex w-full items-center justify-between gap-2 rounded-xl transition"
          :class="
            item.disabled
              ? 'cursor-not-allowed opacity-40'
              : item.danger
                ? 'text-rose-500 hover:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25'
                : 'ui-btn-secondary bg-transparent'
          "
        >
          <button
            type="button"
            :disabled="item.disabled"
            class="flex flex-1 items-center gap-2 truncate px-2.5 py-1.5 text-left text-[13px]"
            @click="item.action?.(); ui.closeContextMenu()"
          >
            <component
              :is="item.icon ? MENU_ICONS[item.icon] : undefined"
              v-if="item.icon && MENU_ICONS[item.icon]"
              class="h-3.5 w-3.5 shrink-0 opacity-80"
            />
            <span class="truncate">{{ item.label }}</span>
          </button>

          <!-- 行内右侧快捷按钮（如「更换壁纸」行内附带下载按钮） -->
          <div v-if="item.inlineActions?.length" class="flex shrink-0 items-center gap-0.5 pr-1.5">
            <button
              v-for="(act, aIdx) in item.inlineActions"
              :key="aIdx"
              type="button"
              :title="act.title"
              :aria-label="act.title"
              class="ui-icon-btn rounded-lg p-1"
              @click.stop="act.action(); ui.closeContextMenu()"
            >
              <component
                :is="MENU_ICONS[act.icon]"
                v-if="MENU_ICONS[act.icon]"
                class="h-3.5 w-3.5"
              />
            </button>
          </div>

          <span v-else-if="item.shortcut" class="ui-text-muted shrink-0 pr-2.5 text-[11px]">
            {{ item.shortcut }}
          </span>
        </div>
      </template>
    </div>
  </Teleport>
</template>
