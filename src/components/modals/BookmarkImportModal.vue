<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckSquare, FileUp, Square, X } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { parseBookmarksHtml, type ParsedBookmarkGroup } from '@/utils/bookmarks'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const parsedGroups = ref<ParsedBookmarkGroup[]>([])
const selectedNames = ref<Set<string>>(new Set())
const importMode = ref<'new-groups' | 'folders-in-current'>('folders-in-current')

const selectedTotalLinks = computed(() => {
  return parsedGroups.value
    .filter((g) => selectedNames.value.has(g.name))
    .reduce((sum, g) => sum + g.links.length, 0)
})

async function onFileSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const text = await file.text()
  const groups = parseBookmarksHtml(text)
  parsedGroups.value = groups
  selectedNames.value = new Set(groups.map((g) => g.name))
  if (groups.length === 0) {
    ui.notify('未在该文件中解析到有效的 http/https 书签', 'error')
  }
  ;(e.target as HTMLInputElement).value = ''
}

function toggleSelect(name: string) {
  const next = new Set(selectedNames.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  selectedNames.value = next
}

function confirmImport() {
  const chosen = parsedGroups.value.filter((g) => selectedNames.value.has(g.name))
  if (!chosen.length) {
    ui.notify('请至少勾选一个分组', 'info')
    return
  }
  workspace.importBookmarkGroups(chosen, importMode.value)
  parsedGroups.value = []
  ui.showBookmarkImportModal = false
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showBookmarkImportModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      @click.self="ui.showBookmarkImportModal = false"
    >
      <div class="glass-panel flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl text-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 class="text-base font-semibold">导入浏览器书签 (HTML)</h2>
          <button
            type="button"
            aria-label="关闭书签导入弹窗"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            @click="ui.showBookmarkImportModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto p-6">
          <label
            class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/5 px-4 py-8 text-center transition hover:border-indigo-400 hover:bg-white/10"
          >
            <FileUp class="h-8 w-8 text-indigo-300" />
            <span class="text-sm font-medium">选择 Chrome / Edge / Firefox 导出的书签 HTML 文件</span>
            <span class="text-xs text-white/55">在浏览器书签管理器中点击“导出书签”即可获得 .html 文件</span>
            <input type="file" accept=".html,.htm" class="hidden" @change="onFileSelected" />
          </label>

          <template v-if="parsedGroups.length > 0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs text-white/75">
                已识别 {{ parsedGroups.length }} 个书签目录（已选 {{ selectedTotalLinks }} 条链接）
              </span>
              <div class="flex gap-1.5 text-xs">
                <button
                  type="button"
                  class="rounded-xl px-3 py-1 transition"
                  :class="importMode === 'folders-in-current' ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75'"
                  @click="importMode = 'folders-in-current'"
                >
                  作为文件夹导入当前分组
                </button>
                <button
                  type="button"
                  class="rounded-xl px-3 py-1 transition"
                  :class="importMode === 'new-groups' ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75'"
                  @click="importMode = 'new-groups'"
                >
                  各自建为左侧新分组
                </button>
              </div>
            </div>

            <div class="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              <button
                v-for="group in parsedGroups"
                :key="group.name"
                type="button"
                class="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/6 px-3.5 py-2 text-left text-xs transition hover:bg-white/12"
                @click="toggleSelect(group.name)"
              >
                <span class="flex items-center gap-2 truncate">
                  <CheckSquare v-if="selectedNames.has(group.name)" class="h-4 w-4 text-indigo-400" />
                  <Square v-else class="h-4 w-4 text-white/45" />
                  <span class="truncate font-medium">{{ group.name }}</span>
                </span>
                <span class="shrink-0 text-white/60">{{ group.links.length }} 条</span>
              </button>
            </div>
          </template>
        </div>

        <div class="flex justify-end gap-2 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            class="rounded-xl bg-white/10 px-4 py-2 text-xs text-white/80 hover:bg-white/15"
            @click="ui.showBookmarkImportModal = false"
          >
            关闭
          </button>
          <button
            type="button"
            :disabled="selectedTotalLinks === 0"
            class="rounded-xl bg-indigo-500 px-5 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-45"
            @click="confirmImport"
          >
            导入所选 ({{ selectedTotalLinks }})
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>
