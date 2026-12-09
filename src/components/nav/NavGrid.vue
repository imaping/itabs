<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus } from 'lucide-vue-next'
import type { GridItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import FolderTile from './FolderTile.vue'
import LinkTile from './LinkTile.vue'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeGroup = computed(() => {
  return workspace.groups.find((g) => g.id === ui.activeGroupId) || workspace.groups[0]
})

const iconCfg = computed(() => workspace.settings.icon)

const draggedId = ref<string | null>(null)
const dragOverId = ref<string | null>(null)
const dragMode = ref<'reorder' | 'merge'>('reorder')

const labelArea = computed(() => (iconCfg.value.showLabel ? 28 : 0))
const cellWidth = computed(() => iconCfg.value.size + 24)
const cellHeight = computed(() => iconCfg.value.size + labelArea.value)

const gridStyle = computed(() => ({
  maxWidth: `${iconCfg.value.maxWidth}px`,
  columnGap: `${iconCfg.value.gap}px`,
  rowGap: `${Math.max(12, Math.round(iconCfg.value.gap * 0.85))}px`,
  gridTemplateColumns: `repeat(auto-fit, ${cellWidth.value}px)`,
  gridAutoRows: `${cellHeight.value}px`,
  justifyContent: 'center',
}))

function getSpanClass(item: GridItem): string {
  if (item.size === '2x1') return 'col-span-2 row-span-1'
  if (item.size === '2x2') return 'col-span-2 row-span-2'
  return 'col-span-1 row-span-1'
}

function onDragStart(item: GridItem, e: DragEvent) {
  if (!auth.canEdit) {
    e.preventDefault()
    return
  }
  draggedId.value = item.id
  e.dataTransfer?.setData('text/plain', item.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOver(target: GridItem, e: DragEvent) {
  if (!draggedId.value || draggedId.value === target.id) return
  e.preventDefault()

  const draggedItem = activeGroup.value?.items.find((i) => i.id === draggedId.value)
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const relX = (e.clientX - rect.left) / rect.width
  const relY = (e.clientY - rect.top) / rect.height

  // 拖到文件夹任意位置，或拖到另一图标中心区域（中间 45%）触发合并
  const isInCenter = relX > 0.28 && relX < 0.72 && relY > 0.22 && relY < 0.78
  if (draggedItem?.type === 'link' && (target.type === 'folder' || (target.type === 'link' && isInCenter))) {
    dragMode.value = 'merge'
  } else {
    dragMode.value = 'reorder'
  }
  dragOverId.value = target.id
}

function onDrop(target: GridItem, e: DragEvent) {
  e.preventDefault()
  if (!activeGroup.value || !draggedId.value || draggedId.value === target.id) return

  if (dragMode.value === 'merge') {
    workspace.mergeIntoFolder(activeGroup.value.id, draggedId.value, target.id)
  } else {
    workspace.reorderItems(activeGroup.value.id, draggedId.value, target.id)
  }

  draggedId.value = null
  dragOverId.value = null
}

function onDragEnd() {
  draggedId.value = null
  dragOverId.value = null
}
</script>

<template>
  <section
    v-if="activeGroup"
    class="mx-auto grid w-full grid-flow-dense pb-12"
    :style="gridStyle"
  >
    <div
      v-for="item in activeGroup.items"
      :key="item.id"
      :draggable="auth.canEdit"
      class="relative rounded-2xl transition-all duration-150"
      :class="[
        getSpanClass(item),
        draggedId === item.id ? 'opacity-40 scale-95' : '',
        dragOverId === item.id && dragMode === 'merge'
          ? 'ring-2 ring-emerald-400 bg-emerald-400/15 scale-105'
          : '',
        dragOverId === item.id && dragMode === 'reorder'
          ? 'ring-2 ring-indigo-400/80'
          : '',
      ]"
      @dragstart="onDragStart(item, $event)"
      @dragover="onDragOver(item, $event)"
      @drop="onDrop(item, $event)"
      @dragend="onDragEnd"
    >
      <LinkTile v-if="item.type === 'link'" :item="item" :group-id="activeGroup.id" />
      <FolderTile v-else-if="item.type === 'folder'" :item="item" :group-id="activeGroup.id" />
    </div>

    <!-- 已解锁编辑状态：显示添加网址入口 -->
    <button
      v-if="auth.canEdit"
      type="button"
      class="group col-span-1 row-span-1 flex flex-col items-center justify-start gap-2 rounded-2xl text-center transition"
      title="添加网址图标"
      @click="ui.openAddLinkModal('catalog')"
    >
      <div
        class="flex items-center justify-center border border-dashed border-white/30 bg-white/10 text-white/75 backdrop-blur-md transition group-hover:-translate-y-0.5 group-hover:border-white/60 group-hover:bg-white/20 group-hover:text-white"
        :style="{
          width: `${iconCfg.size}px`,
          height: `${iconCfg.size}px`,
          borderRadius: `${iconCfg.style === 'circle' ? 9999 : iconCfg.radius}px`,
        }"
      >
        <Plus class="h-6 w-6" />
      </div>
      <span
        v-if="iconCfg.showLabel"
        class="leading-5 text-white/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]"
        :style="{ fontSize: `${iconCfg.labelSize}px` }"
      >
        添加图标
      </span>
    </button>
  </section>
</template>
