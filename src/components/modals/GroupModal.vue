<script setup lang="ts">
import { ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { GROUP_ICON_OPTIONS } from '@shared/presets'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { resolveGroupIcon } from '@/utils/icons'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const name = ref('')
const icon = ref<string>('Home')

watch(
  () => ui.showGroupModal,
  (open) => {
    if (!open) return
    if (ui.editingGroup) {
      name.value = ui.editingGroup.name
      icon.value = ui.editingGroup.icon
    } else {
      name.value = ''
      icon.value = 'Bookmark'
    }
  },
)

function submit() {
  const clean = name.value.trim()
  if (!clean) {
    ui.notify('请输入分组名称', 'error')
    return
  }
  if (ui.editingGroup) {
    workspace.updateGroup(ui.editingGroup.id, { name: clean, icon: icon.value })
    ui.notify('分组已更新', 'success')
  } else {
    workspace.addGroup(clean, icon.value)
    ui.notify(`已新建分组「${clean}」`, 'success')
  }
  ui.showGroupModal = false
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showGroupModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      @click.self="ui.showGroupModal = false"
    >
      <div class="glass-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="ui-text text-base font-semibold">
            {{ ui.editingGroup ? '编辑分组' : '新建分组' }}
          </h2>
          <button
            type="button"
            aria-label="关闭分组弹窗"
            class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
            @click="ui.showGroupModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-4">
          <div>
            <label class="ui-text-secondary mb-1.5 block text-xs">分组名称</label>
            <input
              v-model="name"
              type="text"
              maxlength="16"
              placeholder="如：开发、AI、文档、摸鱼"
              class="ui-input w-full rounded-xl px-3 py-2 text-sm"
              @keydown.enter="submit"
            />
          </div>

          <div>
            <label class="ui-text-secondary mb-1.5 block text-xs">选择图标</label>
            <div class="grid grid-cols-6 gap-2">
              <button
                v-for="opt in GROUP_ICON_OPTIONS"
                :key="opt"
                type="button"
                class="flex h-10 items-center justify-center rounded-xl transition"
                :class="icon === opt ? 'ui-btn-accent shadow-md' : 'ui-btn-secondary'"
                @click="icon = opt"
              >
                <component :is="resolveGroupIcon(opt)" class="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              class="ui-btn-secondary rounded-xl px-4 py-2 text-xs"
              @click="ui.showGroupModal = false"
            >
              取消
            </button>
            <button
              type="button"
              class="ui-btn-accent rounded-xl px-5 py-2 text-xs font-medium"
              @click="submit"
            >
              确认
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
