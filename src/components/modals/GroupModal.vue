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
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      @click.self="ui.showGroupModal = false"
    >
      <div class="glass-panel w-full max-w-md rounded-3xl p-6 text-white shadow-2xl">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-base font-semibold">
            {{ ui.editingGroup ? '编辑分组' : '新建分组' }}
          </h2>
          <button
            type="button"
            aria-label="关闭分组弹窗"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            @click="ui.showGroupModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-4">
          <div>
            <label class="mb-1.5 block text-xs text-white/75">分组名称</label>
            <input
              v-model="name"
              type="text"
              maxlength="16"
              placeholder="如：开发、AI、文档、摸鱼"
              class="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm text-white placeholder-white/45 outline-none focus:border-indigo-400"
              @keydown.enter="submit"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-xs text-white/75">选择图标</label>
            <div class="grid grid-cols-6 gap-2">
              <button
                v-for="opt in GROUP_ICON_OPTIONS"
                :key="opt"
                type="button"
                class="flex h-10 items-center justify-center rounded-xl transition"
                :class="
                  icon === opt
                    ? 'bg-indigo-500 text-white shadow-md'
                    : 'bg-white/8 text-white/75 hover:bg-white/15 hover:text-white'
                "
                @click="icon = opt"
              >
                <component :is="resolveGroupIcon(opt)" class="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              class="rounded-xl bg-white/10 px-4 py-2 text-xs text-white/80 hover:bg-white/15"
              @click="ui.showGroupModal = false"
            >
              取消
            </button>
            <button
              type="button"
              class="rounded-xl bg-indigo-500 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-400"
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
