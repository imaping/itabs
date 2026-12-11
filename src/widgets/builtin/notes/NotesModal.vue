<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Pin, Plus, StickyNote, Trash2, X } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import SelectMenu from '@/components/common/SelectMenu.vue'
import {
  createNote,
  formatNoteTime,
  NOTE_COLORS,
  NOTES_CONTENT_MAX,
  NOTES_MAX_COUNT,
  noteDisplayTitle,
  noteExcerpt,
  noteLineCount,
  sortNotes,
  type NoteColorId,
  type NoteItem,
  type NotesWidgetConfig,
} from './notesUtils'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: NotesWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<NotesWidgetConfig> | ((prev: NotesWidgetConfig) => NotesWidgetConfig),
  ) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (
    widgetId: string,
    options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
  ) => void
  close: () => void
}>()

const ui = useUiStore()

const draft = reactive({ title: '', content: '' })
const activeId = ref(props.config.activeId || '')
let saveTimer: number | null = null

const notes = computed<NoteItem[]>(() => props.config.notes || [])
const sortedNotes = computed(() => sortNotes(notes.value, props.config.cardOrder))
const activeNote = computed<NoteItem | null>(
  () => notes.value.find((note) => note.id === activeId.value) ?? null,
)

const orderOptions: Array<{ value: NotesWidgetConfig['cardOrder']; label: string }> = [
  { value: 'pinned', label: '置顶优先' },
  { value: 'latest', label: '最近编辑' },
]

const colorOptions = Object.keys(NOTE_COLORS) as NoteColorId[]

const colorSelectOptions = colorOptions.map((key) => ({
  value: key,
  label: NOTE_COLORS[key].name,
}))

watch(
  () => props.config.activeId,
  (id) => {
    if (id && id !== activeId.value) {
      flushSave()
      activeId.value = id
      loadDraft()
    }
  },
)

watch(
  activeId,
  () => {
    loadDraft()
  },
  { immediate: true },
)

function loadDraft() {
  draft.title = activeNote.value?.title ?? ''
  draft.content = activeNote.value?.content ?? ''
}

function flushSave() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer)
    saveTimer = null
  }
  if (!props.canEdit) return
  const note = activeNote.value
  if (!note) return
  const title = draft.title.slice(0, 60)
  const content = draft.content.slice(0, NOTES_CONTENT_MAX)
  if (note.title === title && note.content === content) return
  const noteId = note.id
  props.updateConfig((prev) => ({
    ...prev,
    notes: (prev.notes || []).map((entry) =>
      entry.id === noteId ? { ...entry, title, content, updatedAt: Date.now() } : entry,
    ),
  }))
}

function scheduleSave() {
  if (saveTimer !== null) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    flushSave()
  }, 450)
}

function selectNote(id: string) {
  flushSave()
  activeId.value = id
  props.updateConfig({ activeId: id })
  loadDraft()
}

function addNote() {
  if (!props.canEdit) return
  if (notes.value.length >= NOTES_MAX_COUNT) {
    ui.notify(`便签数量已达上限（${NOTES_MAX_COUNT} 张）`, 'error')
    return
  }
  flushSave()
  const note = createNote()
  props.updateConfig((prev) => ({
    ...prev,
    notes: [note, ...(prev.notes || [])],
    activeId: note.id,
  }))
  activeId.value = note.id
  loadDraft()
  ui.notify('已新建便签', 'success', 1500)
}

function removeNote(note: NoteItem) {
  if (!props.canEdit) return
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer)
    saveTimer = null
  }
  const remaining = notes.value.filter((entry) => entry.id !== note.id)
  const nextActive = remaining[0]?.id ?? ''
  props.updateConfig({ notes: remaining, activeId: nextActive })
  activeId.value = nextActive
  loadDraft()
  ui.notify('已删除便签', 'info', 1500)
}

function togglePin(note: NoteItem) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    notes: (prev.notes || []).map((entry) =>
      entry.id === note.id ? { ...entry, pinned: !entry.pinned } : entry,
    ),
  }))
}

function setColor(color: NoteColorId) {
  if (!props.canEdit) return
  const note = activeNote.value
  if (!note) return
  props.updateConfig((prev) => ({
    ...prev,
    notes: (prev.notes || []).map((entry) => (entry.id === note.id ? { ...entry, color } : entry)),
  }))
}

function closeModal() {
  flushSave()
  props.close()
}

onBeforeUnmount(() => {
  flushSave()
})

const wordCount = computed(() => draft.content.replace(/\s/g, '').length)
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
          <StickyNote class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">备忘录</h2>
          <p class="ui-text-muted text-[11px]">
            共 {{ notes.length }} 张便签 · 编辑内容会自动保存到本机
          </p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭备忘录弹窗"
        @click="closeModal"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
      <!-- 左栏：便签列表 -->
      <aside class="ui-border flex min-h-0 flex-col gap-2 border-b p-4 md:col-span-4 md:border-r md:border-b-0">
        <div class="flex items-center justify-between gap-2">
          <h3 class="ui-text text-xs font-semibold">全部便签</h3>
          <button
            v-if="canEdit"
            type="button"
            class="ui-btn-accent flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium"
            @click="addNote"
          >
            <Plus class="h-3 w-3" />
            新建
          </button>
        </div>

        <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          <button
            v-for="note in sortedNotes"
            :key="note.id"
            type="button"
            class="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition"
            :class="
              activeId === note.id
                ? 'ui-accent-soft'
                : 'ui-btn-secondary bg-transparent'
            "
            @click="selectNote(note.id)"
          >
            <span
              class="mt-1 h-2 w-2 shrink-0 rounded-full"
              :style="{ backgroundColor: NOTE_COLORS[note.color].dot }"
            />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1">
                <Pin v-if="note.pinned" class="h-2.5 w-2.5 shrink-0 text-amber-500" />
                <span class="ui-text truncate text-xs font-medium">{{ noteDisplayTitle(note) }}</span>
              </div>
              <p class="ui-text-muted mt-0.5 truncate text-[10px]">
                {{ noteExcerpt(note.content, 40) || '空白便签' }}
              </p>
              <span class="ui-text-muted text-[9px]">{{ formatNoteTime(note.updatedAt) }}</span>
            </div>
          </button>

          <div v-if="notes.length === 0" class="ui-text-muted py-10 text-center text-xs">
            还没有便签，点击「新建」开始记录
          </div>
        </div>

        <div v-if="canEdit" class="ui-surface rounded-2xl p-3">
          <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片排序</div>
          <SelectMenu
            :model-value="config.cardOrder"
            :options="orderOptions"
            size="sm"
            class="w-full"
            @update:modelValue="updateConfig({ cardOrder: $event as NotesWidgetConfig['cardOrder'] })"
          />
          <label class="mt-2.5 flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">卡片显示正文摘要</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.showExcerpt"
              @change="updateConfig({ showExcerpt: !config.showExcerpt })"
            />
          </label>
        </div>
      </aside>

      <!-- 右栏：编辑区 -->
      <section class="flex min-h-0 flex-col gap-3 p-4 md:col-span-8">
        <template v-if="activeNote">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span
                class="h-2.5 w-2.5 rounded-full"
                :style="{ backgroundColor: NOTE_COLORS[activeNote.color].accent }"
              />
              <span class="ui-text-muted text-[11px]">
                最近编辑 {{ formatNoteTime(activeNote.updatedAt) }}
              </span>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="ui-btn-secondary flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                @click="togglePin(activeNote)"
              >
                <Pin class="h-3 w-3" :class="activeNote.pinned ? 'text-amber-500' : ''" />
                {{ activeNote.pinned ? '取消置顶' : '置顶' }}
              </button>
              <button
                type="button"
                class="flex items-center gap-1 rounded-lg bg-rose-500/12 px-2 py-1 text-[11px] font-medium text-rose-500 transition hover:bg-rose-500/22 dark:text-rose-300"
                @click="removeNote(activeNote)"
              >
                <Trash2 class="h-3 w-3" />
                删除
              </button>
            </div>
          </div>

          <input
            v-model="draft.title"
            type="text"
            maxlength="60"
            placeholder="便签标题（可留空，取正文首行）"
            class="ui-input w-full rounded-xl px-3 py-2 text-sm font-semibold"
            @input="scheduleSave"
          />

          <textarea
            v-model="draft.content"
            :maxlength="NOTES_CONTENT_MAX"
            placeholder="写点什么…（自动保存到本机浏览器）"
            class="ui-input min-h-0 w-full flex-1 resize-none rounded-xl px-3 py-2.5 text-sm leading-relaxed"
            @input="scheduleSave"
          />

          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-1.5">
              <button
                v-for="cid in colorOptions"
                :key="cid"
                type="button"
                class="h-6 w-6 rounded-full border-2 transition hover:scale-110"
                :class="
                  activeNote.color === cid
                    ? 'border-[var(--accent-color)]'
                    : 'border-transparent'
                "
                :style="{ backgroundColor: NOTE_COLORS[cid].accent }"
                :title="NOTE_COLORS[cid].name"
                :aria-label="NOTE_COLORS[cid].name"
                @click="setColor(cid)"
              />
              <SelectMenu
                :model-value="activeNote.color"
                :options="colorSelectOptions"
                size="sm"
                class="ml-1 w-24"
                @update:modelValue="setColor($event as NoteColorId)"
              />
            </div>
            <span class="ui-text-muted shrink-0 text-[11px]">
              {{ wordCount }} 字 · {{ noteLineCount(draft.content) }} 行
            </span>
          </div>
        </template>

        <div v-else class="ui-text-muted my-auto text-center text-xs">
          左侧选择一张便签，或点击「新建」创建第一张便签
        </div>
      </section>
    </div>
  </div>
</template>
