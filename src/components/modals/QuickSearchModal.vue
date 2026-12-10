<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { CornerDownLeft, Folder, Search } from 'lucide-vue-next'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { executeBuiltinAction } from '@/utils/builtinActions'
import { openExternalUrl } from '@/utils/extension'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const keyword = ref('')
const selectedIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

const allLinks = computed(() => workspace.getAllLinksFlat())

const results = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return allLinks.value.slice(0, 12)
  return allLinks.value
    .filter((entry) => {
      const hay = [
        entry.link.title,
        entry.link.description || '',
        entry.link.url,
        entry.groupName,
        entry.folderTitle || '',
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
    .slice(0, 20)
})

watch(
  () => ui.showQuickSearch,
  async (open) => {
    if (!open) return
    keyword.value = ''
    selectedIndex.value = 0
    await nextTick()
    inputRef.value?.focus()
  },
)

watch(keyword, () => {
  selectedIndex.value = 0
})

function openEntry(index: number) {
  const target = results.value[index]
  if (!target) return
  ui.showQuickSearch = false
  if (executeBuiltinAction(target.link.url, ui)) return
  openExternalUrl(target.link.url, true)
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (results.value.length) {
      selectedIndex.value = (selectedIndex.value + 1) % results.value.length
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (results.value.length) {
      selectedIndex.value =
        selectedIndex.value <= 0 ? results.value.length - 1 : selectedIndex.value - 1
    }
  } else if (e.key === 'Enter') {
    e.preventDefault()
    openEntry(selectedIndex.value)
  } else if (e.key === 'Escape') {
    ui.showQuickSearch = false
  }
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showQuickSearch"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-sm"
      @click.self="ui.showQuickSearch = false"
    >
      <div class="glass-panel w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl">
        <div class="ui-border flex items-center gap-3 border-b px-4 py-3.5">
          <Search class="ui-text-muted h-4.5 w-4.5 shrink-0" />
          <input
            ref="inputRef"
            v-model="keyword"
            type="text"
            placeholder="快速检索全部书签（标题 / 网址 / 备注 / 分组）..."
            class="ui-text flex-1 bg-transparent text-sm outline-none placeholder:text-[color:var(--ui-text-muted)]"
            @keydown="onKeyDown"
          />
          <kbd class="ui-surface ui-text-muted rounded-lg px-2 py-0.5 text-[10px] font-medium">
            ESC
          </kbd>
        </div>

        <div class="max-h-[52vh] overflow-y-auto p-2">
          <div v-if="results.length === 0" class="ui-text-muted py-10 text-center text-xs">
            没有匹配的书签
          </div>

          <button
            v-for="(entry, idx) in results"
            :key="`${entry.groupId}-${entry.link.id}`"
            type="button"
            class="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition"
            :class="idx === selectedIndex ? 'ui-accent-soft border' : 'ui-btn-secondary border border-transparent bg-transparent'"
            @mouseenter="selectedIndex = idx"
            @click="openEntry(idx)"
          >
            <div class="flex min-w-0 items-center gap-3">
              <SiteIcon
                :icon="entry.link.icon"
                :title="entry.link.title"
                :url="entry.link.url"
                :size-px="34"
                :radius-px="10"
              />
              <div class="min-w-0">
                <div class="ui-text truncate text-sm font-medium">{{ entry.link.title }}</div>
                <div class="ui-text-muted truncate text-xs">
                  {{ entry.link.description || entry.link.url }}
                </div>
              </div>
            </div>

            <div class="ui-text-muted flex shrink-0 items-center gap-2 text-[11px]">
              <span class="ui-surface rounded-lg px-2 py-0.5">{{ entry.groupName }}</span>
              <span v-if="entry.folderTitle" class="ui-surface flex items-center gap-1 rounded-lg px-2 py-0.5">
                <Folder class="h-3 w-3" />
                {{ entry.folderTitle }}
              </span>
              <CornerDownLeft v-if="idx === selectedIndex" class="h-3.5 w-3.5" style="color: var(--accent-color)" />
            </div>
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>
