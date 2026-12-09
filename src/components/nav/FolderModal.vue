<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import type { FolderItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import LinkTile from './LinkTile.vue'

const auth = useAuthStore()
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
const draggedChildId = ref<string | null>(null)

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
  }
}

function onChildDrop(targetId: string) {
  if (!folder.value || !ui.openFolderRef || !draggedChildId.value) return
  workspace.reorderFolderChildren(ui.openFolderRef.groupId, folder.value.id, draggedChildId.value, targetId)
  draggedChildId.value = null
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="folder && ui.openFolderRef"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      @click.self="ui.closeFolder()"
    >
      <div class="glass-panel w-full max-w-xl rounded-3xl p-6 text-white shadow-2xl">
        <div class="mb-5 flex items-center justify-between gap-3">
          <input
            v-model="titleInput"
            type="text"
            :readonly="!auth.canEdit"
            class="flex-1 rounded-xl bg-transparent px-2 py-1 text-lg font-semibold text-white outline-none transition focus:bg-white/10"
            @blur="commitTitle"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
          <button
            type="button"
            aria-label="关闭文件夹"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition hover:bg-white/12 hover:text-white"
            @click="ui.closeFolder()"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <div class="grid max-h-[60vh] grid-cols-4 gap-4 overflow-y-auto p-1 sm:grid-cols-5">
          <div
            v-for="child in folder.children"
            :key="child.id"
            :draggable="auth.canEdit"
            @dragstart="draggedChildId = child.id"
            @dragover.prevent
            @drop="onChildDrop(child.id)"
            @dragend="draggedChildId = null"
          >
            <LinkTile
              :item="child"
              :group-id="ui.openFolderRef.groupId"
              :folder-id="folder.id"
            />
          </div>

          <button
            v-if="auth.canEdit"
            type="button"
            class="flex flex-col items-center justify-start gap-2 rounded-2xl p-1 text-center text-white/75 transition hover:text-white"
            @click="ui.openAddLinkModal('custom', folder.id)"
          >
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-white/30 bg-white/10 hover:bg-white/20">
              <Plus class="h-5 w-5" />
            </div>
            <span class="text-xs">添加网址</span>
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>
