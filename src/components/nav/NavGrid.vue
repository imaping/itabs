<script setup lang="ts">
import { computed } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import type { GridItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import FolderTile from './FolderTile.vue'
import LinkTile from './LinkTile.vue'

const auth = useAuthStore()
const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeGroup = computed(() => {
  return workspace.groups.find((g) => g.id === ui.activeGroupId) || workspace.groups[0]
})

const iconCfg = computed(() => workspace.settings.icon)
const labelArea = computed(() => (iconCfg.value.showLabel ? 28 : 0))
const cellWidth = computed(() => iconCfg.value.size + 24)
const cellHeight = computed(() => iconCfg.value.size + labelArea.value)
const rowGap = computed(() => Math.max(12, Math.round(iconCfg.value.gap * 0.85)))
const card2x2Height = computed(() => cellHeight.value + rowGap.value + iconCfg.value.size)

const gridStyle = computed(() => ({
  maxWidth: `${iconCfg.value.maxWidth}px`,
  columnGap: `${iconCfg.value.gap}px`,
  rowGap: `${rowGap.value}px`,
  gridTemplateColumns: `repeat(auto-fit, ${cellWidth.value}px)`,
  gridAutoRows: `${cellHeight.value}px`,
  justifyContent: 'center',
}))

const transitionName = computed(() =>
  ui.groupSlideDirection === 'up' ? 'group-slide-up' : 'group-slide-down',
)

function getSpanClass(item: GridItem): string {
  if (item.size === '2x1') return 'col-span-2 row-span-1'
  if (item.size === '2x2') return 'col-span-2 row-span-2'
  return 'col-span-1 row-span-1'
}

function getPlaceholderStyle(item: GridItem) {
  if (item.size === '2x1') {
    return {
      width: '100%',
      height: `${iconCfg.value.size}px`,
      borderRadius: `${Math.max(16, iconCfg.value.radius)}px`,
    }
  }
  if (item.size === '2x2') {
    return {
      width: '100%',
      height: `${card2x2Height.value}px`,
      borderRadius: `${Math.max(20, iconCfg.value.radius)}px`,
    }
  }
  return {
    width: `${iconCfg.value.size}px`,
    height: `${iconCfg.value.size}px`,
    borderRadius: `${iconCfg.value.style === 'circle' ? 9999 : iconCfg.value.radius}px`,
  }
}

function onTilePointerDown(item: GridItem, e: PointerEvent) {
  if (!activeGroup.value || !auth.canEdit) return
  if ((e.target as HTMLElement | null)?.closest('[data-delete-badge="true"]')) return
  drag.startPointerDown(e, {
    source: 'desktop',
    groupId: activeGroup.value.id,
    item,
    anchorEl: e.currentTarget as HTMLElement,
  })
}

function onDeleteInEditMode(itemId: string) {
  if (!activeGroup.value) return
  workspace.deleteItem(activeGroup.value.id, itemId)
}
</script>

<template>
  <Transition :name="transitionName" mode="out-in">
    <div v-if="activeGroup" :key="activeGroup.id" class="w-full">
      <TransitionGroup
        tag="section"
        name="grid-move"
        class="mx-auto grid w-full grid-flow-dense pb-12"
        :style="gridStyle"
      >
        <div
          v-for="(item, idx) in activeGroup.items"
          :key="item.id"
          data-drag-scope="desktop"
          :data-drag-item-id="item.id"
          :data-drag-item-type="item.type"
          class="relative rounded-2xl transition-all duration-200"
          :class="[
            getSpanClass(item),
            drag.mergeTargetId === item.id ? 'will-folder-ring z-10' : '',
            ui.isEditHomeMode && drag.draggedItemId !== item.id
              ? idx % 2 === 0
                ? 'icon-swing'
                : 'icon-swing-alt'
              : '',
          ]"
          @pointerdown="onTilePointerDown(item, $event)"
          @click.stop
        >
          <!-- 拖拽原槽位半透明磨砂占位框（保持原组件挂载，避免松手重建图标） -->
          <div
            v-if="drag.draggedItemId === item.id && drag.session?.source === 'desktop'"
            class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-start"
          >
            <div
              class="border border-white/25 bg-white/15 backdrop-blur-md transition-all"
              :style="getPlaceholderStyle(item)"
            />
          </div>

          <!-- 正常渲染（被拖拽时仅隐藏视觉，保持 DOM 与 <img> 实例复用） -->
          <div
            class="h-full w-full"
            :class="
              drag.draggedItemId === item.id && drag.session?.source === 'desktop'
                ? 'pointer-events-none invisible'
                : ''
            "
          >
            <LinkTile v-if="item.type === 'link'" :item="item" :group-id="activeGroup.id" />
            <FolderTile v-else-if="item.type === 'folder'" :item="item" :group-id="activeGroup.id" />

            <!-- 悬停合并文件夹可视化提示胶囊 -->
            <div
              v-if="drag.mergeTargetId === item.id"
              class="pointer-events-none absolute -top-7 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white shadow-lg"
              style="background: var(--accent-color)"
            >
              {{ drag.mergeTargetType === 'folder' ? '松手移入文件夹' : '松手合并文件夹' }}
            </div>

            <!-- 编辑主页模式右上角圆形删除角标 -->
            <button
              v-if="ui.isEditHomeMode && auth.canEdit"
              type="button"
              data-delete-badge="true"
              aria-label="删除项目"
              class="absolute -top-1.5 right-1.5 z-20 flex h-5.5 w-5.5 items-center justify-center rounded-full border border-white/30 bg-slate-900/75 text-white shadow-md backdrop-blur-md transition hover:scale-110 hover:bg-rose-500"
              @click.stop="onDeleteInEditMode(item.id)"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <!-- 已解锁编辑状态：末尾添加网址入口 -->
        <button
          v-if="auth.canEdit"
          key="__add_tile__"
          type="button"
          class="group col-span-1 row-span-1 flex flex-col items-center justify-start gap-2 rounded-2xl text-center transition"
          :class="ui.isEditHomeMode ? 'icon-swing' : ''"
          title="添加网址图标"
          @click.stop="ui.openAddLinkModal('custom')"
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
      </TransitionGroup>
    </div>
  </Transition>
</template>
