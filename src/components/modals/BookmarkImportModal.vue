<script setup lang="ts">
import { computed, ref } from 'vue'
import { BookmarkCheck, CheckSquare, FileUp, Loader2, Square } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { parseBookmarksHtml, type ParsedBookmarkGroup } from '@/utils/bookmarks'
import { readBrowserBookmarkGroups, supportsNativeBookmarksImport } from '@/utils/extension'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const parsedGroups = ref<ParsedBookmarkGroup[]>([])
const selectedNames = ref<Set<string>>(new Set())
const importMode = ref<'new-groups' | 'folders-in-current'>('folders-in-current')
const readingNative = ref(false)
const canImportNative = supportsNativeBookmarksImport()

const selectedTotalLinks = computed(() => {
  return parsedGroups.value
    .filter((g) => selectedNames.value.has(g.name))
    .reduce((sum, g) => sum + g.links.length, 0)
})

async function loadNativeBrowserBookmarks() {
  if (readingNative.value) return
  readingNative.value = true
  try {
    const groups = await readBrowserBookmarkGroups()
    parsedGroups.value = groups
    selectedNames.value = new Set(groups.map((g) => g.name))
    if (groups.length === 0) {
      ui.notify('当前浏览器书签中未找到有效的 http/https 网址', 'info')
    } else {
      ui.notify(`已读取 ${groups.length} 个浏览器书签目录`, 'success')
    }
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '读取浏览器书签失败', 'error')
  } finally {
    readingNative.value = false
  }
}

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
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      @click.self="ui.showBookmarkImportModal = false"
    >
      <div class="glass-panel flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl shadow-2xl">
        <div class="ui-border flex items-center justify-between border-b px-6 py-4">
          <h2 class="ui-text text-base font-semibold">
            {{ canImportNative ? '导入浏览器书签' : '导入浏览器书签 (HTML)' }}
          </h2>
          <span class="ui-text-muted text-[11px]">点击空白或 ESC 关闭</span>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto p-6">
          <!-- 浏览器插件模式：一键读取原生书签树（按需申请可选 bookmarks 权限） -->
          <div
            v-if="canImportNative"
            class="ui-surface flex items-center justify-between gap-4 rounded-2xl p-4"
          >
            <div class="flex items-start gap-3">
              <BookmarkCheck class="mt-0.5 h-6 w-6 shrink-0" style="color: var(--accent-color)" />
              <div>
                <div class="ui-text text-sm font-semibold">一键读取当前浏览器书签</div>
                <div class="ui-text-muted mt-0.5 text-xs">
                  免导出文件，直接读取浏览器书签栏与其他目录（首次点击将向浏览器申请书签读取权限）
                </div>
              </div>
            </div>
            <button
              type="button"
              :disabled="readingNative"
              class="ui-btn-accent flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
              @click="loadNativeBrowserBookmarks"
            >
              <Loader2 v-if="readingNative" class="h-3.5 w-3.5 animate-spin" />
              <BookmarkCheck v-else class="h-3.5 w-3.5" />
              {{ readingNative ? '读取中...' : '立即读取' }}
            </button>
          </div>

          <label
            class="ui-surface flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-dashed px-4 text-center transition hover:opacity-90"
            :class="canImportNative ? 'py-5' : 'py-8'"
          >
            <FileUp class="h-7 w-7" style="color: var(--accent-color)" />
            <span class="ui-text text-sm font-medium">
              {{ canImportNative ? '或选择导出的书签 HTML 文件导入' : '选择 Chrome / Edge / Firefox 导出的书签 HTML 文件' }}
            </span>
            <span class="ui-text-muted text-xs">在浏览器书签管理器中点击“导出书签”即可获得 .html 文件</span>
            <input type="file" accept=".html,.htm" class="hidden" @change="onFileSelected" />
          </label>

          <template v-if="parsedGroups.length > 0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="ui-text-secondary text-xs">
                已识别 {{ parsedGroups.length }} 个书签目录（已选 {{ selectedTotalLinks }} 条链接）
              </span>
              <div class="flex gap-1.5 text-xs">
                <button
                  type="button"
                  class="rounded-xl px-3 py-1 transition"
                  :class="importMode === 'folders-in-current' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                  @click="importMode = 'folders-in-current'"
                >
                  作为文件夹导入当前分组
                </button>
                <button
                  type="button"
                  class="rounded-xl px-3 py-1 transition"
                  :class="importMode === 'new-groups' ? 'ui-btn-accent' : 'ui-btn-secondary'"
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
                class="ui-btn-secondary flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-left text-xs"
                @click="toggleSelect(group.name)"
              >
                <span class="flex items-center gap-2 truncate">
                  <CheckSquare v-if="selectedNames.has(group.name)" class="h-4 w-4" style="color: var(--accent-color)" />
                  <Square v-else class="ui-text-muted h-4 w-4" />
                  <span class="ui-text truncate font-medium">{{ group.name }}</span>
                </span>
                <span class="ui-text-muted shrink-0">{{ group.links.length }} 条</span>
              </button>
            </div>
          </template>
        </div>

        <div class="ui-border flex justify-end gap-2 border-t px-6 py-4">
          <button
            type="button"
            class="ui-btn-secondary rounded-xl px-4 py-2 text-xs"
            @click="ui.showBookmarkImportModal = false"
          >
            关闭
          </button>
          <button
            type="button"
            :disabled="selectedTotalLinks === 0"
            class="ui-btn-accent rounded-xl px-5 py-2 text-xs font-medium"
            @click="confirmImport"
          >
            导入所选 ({{ selectedTotalLinks }})
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>
