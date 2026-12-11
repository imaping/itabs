<script setup lang="ts">
import { computed } from 'vue'
import { Pin, Plus, StickyNote } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  formatNoteTime,
  NOTE_COLORS,
  noteDisplayTitle,
  noteExcerpt,
  sortNotes,
  type NoteItem,
  type NotesWidgetConfig,
} from './notesUtils'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: NotesWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<NotesWidgetConfig> | ((prev: NotesWidgetConfig) => NotesWidgetConfig),
  ) => void
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  openModal?: () => void
}>()

const sorted = computed(() => sortNotes(props.config.notes || [], props.config.cardOrder))
const primary = computed<NoteItem | null>(() => sorted.value[0] ?? null)
const others = computed(() => sorted.value.slice(1))

const primaryColor = computed(() => NOTE_COLORS[primary.value?.color ?? 'yellow'] ?? NOTE_COLORS.yellow)

function colorOf(note: NoteItem) {
  return NOTE_COLORS[note.color] ?? NOTE_COLORS.yellow
}

function createNoteFromCard() {
  const commit = props.updateConfig
  if (!commit || !props.canEdit) return
  const note: NoteItem = {
    id: `note-${crypto.randomUUID().slice(0, 8)}`,
    title: '',
    content: '',
    color: 'yellow',
    pinned: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  commit((prev) => ({ ...prev, notes: [note, ...(prev.notes || [])], activeId: note.id }))
  props.openModal?.()
}
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden rounded-[inherit]"
    :class="primaryColor.shell"
  >
    <!-- 便签顶部色条 -->
    <div class="h-1 w-full shrink-0" :style="{ backgroundColor: primaryColor.accent, opacity: 0.85 }" />

    <!-- 空状态 -->
    <div
      v-if="!primary"
      class="flex flex-1 flex-col items-center justify-center gap-1 text-center opacity-70"
    >
      <StickyNote class="h-5 w-5" />
      <span class="text-[10px]">点击新建便签</span>
    </div>

    <!-- 1x1：便签数量 -->
    <div
      v-else-if="size === '1x1'"
      class="flex flex-1 flex-col items-center justify-center gap-0.5 px-1 text-center"
    >
      <span class="text-xl font-bold leading-none">{{ config.notes.length }}</span>
      <span class="text-[9px] opacity-60">张便签</span>
    </div>

    <!-- 2x1：横向最新便签 -->
    <div v-else-if="size === '2x1'" class="flex min-h-0 flex-1 flex-col justify-center gap-0.5 px-3">
      <div class="flex items-center gap-1">
        <Pin v-if="primary.pinned" class="h-3 w-3 shrink-0 opacity-70" />
        <span class="truncate text-xs font-semibold">{{ noteDisplayTitle(primary) }}</span>
      </div>
      <p v-if="config.showExcerpt" class="line-clamp-1 text-[10px] leading-snug opacity-65">
        {{ noteExcerpt(primary.content, 80) || '空白便签，点击开始书写' }}
      </p>
      <span class="text-[9px] opacity-45">{{ formatNoteTime(primary.updatedAt) }}</span>
    </div>

    <!-- 1x2：两张便签堆叠 -->
    <div v-else-if="size === '1x2'" class="flex min-h-0 flex-1 flex-col gap-1 px-1.5 py-1.5">
      <div
        v-for="note in [primary, ...others.slice(0, 1)]"
        :key="note.id"
        class="flex min-h-0 flex-1 flex-col justify-center rounded-lg px-2 py-1"
        :class="colorOf(note).shell"
      >
        <span class="truncate text-[10px] font-semibold">{{ noteDisplayTitle(note) }}</span>
        <span class="truncate text-[9px] opacity-55">
          {{ noteExcerpt(note.content, 28) || '空便签' }}
        </span>
      </div>
    </div>

    <!-- 2x2：主便签正文 -->
    <div v-else-if="size === '2x2'" class="flex min-h-0 flex-1 flex-col p-3">
      <div class="flex items-center justify-between gap-1">
        <div class="flex min-w-0 items-center gap-1">
          <Pin v-if="primary.pinned" class="h-3 w-3 shrink-0 opacity-70" />
          <span class="truncate text-xs font-semibold">{{ noteDisplayTitle(primary) }}</span>
        </div>
        <span class="shrink-0 text-[9px] opacity-50">{{ formatNoteTime(primary.updatedAt) }}</span>
      </div>
      <p
        v-if="config.showExcerpt"
        class="mt-1.5 line-clamp-4 flex-1 text-[11px] leading-relaxed opacity-80"
      >
        {{ noteExcerpt(primary.content, 160) || '空白便签，点击开始书写' }}
      </p>
      <div v-else class="flex-1" />
      <div class="mt-1 flex items-center justify-between">
        <span class="text-[9px] opacity-45">
          {{ others.length > 0 ? `还有 ${others.length} 张便签` : `共 ${config.notes.length} 张` }}
        </span>
        <button
          type="button"
          class="flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[9px] font-medium opacity-70 transition hover:opacity-100"
          @click.stop="createNoteFromCard"
        >
          <Plus class="h-2.5 w-2.5" />
          新建
        </button>
      </div>
    </div>

    <!-- 4x2：便签墙 -->
    <div v-else class="flex min-h-0 flex-1 flex-col p-2.5">
      <div class="flex items-center justify-between px-0.5 pb-1">
        <div class="flex items-center gap-1.5">
          <StickyNote class="h-3.5 w-3.5 opacity-70" />
          <span class="text-xs font-semibold">备忘录</span>
        </div>
        <span class="text-[10px] opacity-55">共 {{ config.notes.length }} 张</span>
      </div>
      <div class="grid min-h-0 flex-1 grid-cols-2 gap-2">
        <div
          v-for="note in sorted.slice(0, 4)"
          :key="note.id"
          class="flex min-h-0 flex-col rounded-xl px-2.5 py-2 shadow-[0_2px_8px_rgba(15,23,42,0.10)]"
          :class="colorOf(note).shell"
        >
          <div class="flex items-center gap-1">
            <Pin v-if="note.pinned" class="h-2.5 w-2.5 shrink-0 opacity-70" />
            <span class="truncate text-[11px] font-semibold">{{ noteDisplayTitle(note) }}</span>
          </div>
          <p v-if="config.showExcerpt" class="mt-1 line-clamp-3 text-[10px] leading-snug opacity-70">
            {{ noteExcerpt(note.content, 70) || '空白便签' }}
          </p>
        </div>
        <button
          v-if="config.notes.length < 4"
          type="button"
          class="flex flex-col items-center justify-center rounded-xl border border-dashed text-[10px] opacity-60 transition hover:opacity-90"
          :style="{ borderColor: primaryColor.accent }"
          @click.stop="createNoteFromCard"
        >
          <Plus class="mb-0.5 h-3.5 w-3.5" />
          新建便签
        </button>
      </div>
    </div>
  </div>
</template>
