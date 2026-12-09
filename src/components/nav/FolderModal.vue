<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import type { FolderItem, LinkItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useDragStore } from '@/stores/useDragStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import LinkTile from './LinkTile.vue'

const auth = useAuthStore()
const drag = useDragStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const folder = computed<FolderItem | null>(() => {
  const refObj = ui.openFolderRef
  if (!refObj) return null
  const group = workspace.groups.find((g) => g.id === refObj.groupId)
  const found = group?.items.find((i): i is FolderItem => i.id === refObj.folderId && i.type === 'folder')
  return found ?? null
})

const titleInput = ref('')

watch(
  folder,
  (val) => {
    if (val) titleInput.value = val.title
  },
  { immediate: true },
)

function commitTitle() {
  if (!folder.value || !ui.openFolderRef || !auth.canEdit) return
  if (titleInput.value.trim() && titleInput.value.trim() !== folder.value.title) {
    workspace.renameFolder(ui.openFolderRef.groupId, folder.value.id, titleInput.value)
  } else {
    titleInput.value = folder.value.title
  }
}

function onChildPointerDown(child: LinkItem, e: PointerEvent) {
  if (!folder.value || !ui.openFolderRef || !auth.canEdit) return
  drag.startPointerDown(e, {
    source: 'folder',
    groupId: ui.openFolderRef.groupId,
    folderId: folder.value.id,
    item: child,
    anchorEl: e.currentTarget as HTMLElement,
  })
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="folder && ui.openFolderRef"
      class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/45 p-4 backdrop-blur-xl"
      @click.self="ui.closeFolder()"
    >
      <!-- 仿 go.itab.link：标题悬浮于磨砂卡片正上方居中，点击直接内联改名，无右上角关闭按钮 -->
      <div class="mb-5 flex w-full max-w-lg justify-center">
        <input
          v-model="titleInput"
          type="text"
          maxlength="20"
          :readonly="!auth.canEdit"
          :title="auth.canEdit ? '点击直接修改文件夹名称，回车或点击外部保存' : folder.title"
          class="w-full max-w-[300px] rounded-full bg-transparent px-4 py-1.5 text-center text-xl font-semibold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] outline-none transition"
          :class="
            auth.canEdit
              ? 'cursor-text hover:bg-black/20 focus:bg-black/40 focus:ring-1 focus:ring-white/30'
              : 'cursor-default'
          "
          @blur="commitTitle"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
      </div>

      <!-- 居中圆角磨砂卡片（拖出卡片外部即自动收起回桌面） -->
      <div
        data-folder-card="true"
        class="glass-panel w-full max-w-[540px] rounded-[28px] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.35)] transition-all duration-200"
        :class="drag.exitingFolder ? 'scale-95 opacity-75' : ''"
      >
        <TransitionGroup
          tag="div"
          name="grid-move"
          class="grid max-h-[58vh] grid-cols-4 gap-4 overflow-y-auto p-1 sm:grid-cols-5"
        >
          <div
            v-for="child in folder.children"
            :key="child.id"
            data-drag-scope="folder"
            :data-drag-item-id="child.id"
            data-drag-item-type="link"
            class="relative rounded-2xl transition-all"
            @pointerdown="onChildPointerDown(child, $event)"
          >
            <!-- 拖拽占位（保持原组件挂载避免松手闪烁） -->
            <div
              v-if="drag.draggedItemId === child.id && drag.session?.source === 'folder'"
              class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-start"
            >
              <div class="h-14 w-14 rounded-2xl border border-white/25 bg-white/15 backdrop-blur-md" />
            </div>

            <div
              class="h-full w-full"
              :class="
                drag.draggedItemId === child.id && drag.session?.source === 'folder'
                  ? 'pointer-events-none invisible'
                  : ''
              "
            >
              <LinkTile
                :item="child"
                :group-id="ui.openFolderRef.groupId"
                :folder-id="folder.id"
              />
            </div>
          </div>

          <button
            v-if="auth.canEdit"
            key="__folder_add__"
            type="button"
            class="ui-text-secondary flex flex-col items-center justify-start gap-2 rounded-2xl p-1 text-center transition"
            @click="ui.openAddLinkModal('custom', folder.id)"
          >
            <div class="ui-surface flex h-14 w-14 items-center justify-center rounded-2xl border-dashed hover:opacity-80">
              <Plus class="h-5 w-5" />
            </div>
            <span class="text-xs">添加网址</span>
          </button>
        </TransitionGroup>

        <p v-if="auth.canEdit" class="ui-text-muted mt-4 text-center text-[11px]">
          拖动图标可排序 · 拖出弹窗外部自动放回桌面 · 点击空白处或 Esc 关闭
        </p>
      </div>
    </div>
  </Transition>
</template>
