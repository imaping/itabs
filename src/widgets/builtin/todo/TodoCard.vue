<script setup lang="ts">
import { computed } from 'vue'
import { Check, ListTodo, Plus } from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import {
  filterTodos,
  formatDueLabel,
  TODO_ALL_LIST_ID,
  TODO_PRIORITY_META,
  TODO_THEMES,
  todoProgress,
  visibleTodos,
  type TodoItem,
  type TodoWidgetConfig,
} from './todoUtils'

const props = defineProps<{
  item: WidgetItem
  size: GridSize
  config: TodoWidgetConfig
  canEdit: boolean
  preview?: boolean
  cardHeight?: number
  cardRadius?: number
  updateConfig?: (
    patch: Partial<TodoWidgetConfig> | ((prev: TodoWidgetConfig) => TodoWidgetConfig),
  ) => void
  notify?: (text: string, type?: 'info' | 'success' | 'error', duration?: number) => void
  openModal?: () => void
}>()

const theme = computed(() => TODO_THEMES[props.config.theme] ?? TODO_THEMES.paper)

const scopedItems = computed(() =>
  filterTodos(props.config.items || [], props.config.activeListId || TODO_ALL_LIST_ID),
)

const visibleList = computed(() => visibleTodos(props.config))
const progress = computed(() => todoProgress(scopedItems.value))

const listName = computed(() => {
  const id = props.config.activeListId
  if (!id || id === TODO_ALL_LIST_ID) return '全部待办'
  return props.config.lists.find((l) => l.id === id)?.name ?? '全部待办'
})

const rowCount = computed(() => {
  if (props.size === '4x2') return 8
  if (props.size === '1x2') return 3
  return 4
})

const rows = computed(() => visibleList.value.slice(0, rowCount.value))
const primary = computed<TodoItem | null>(
  () => visibleList.value.find((item) => !item.done) ?? visibleList.value[0] ?? null,
)
const hiddenCount = computed(() => Math.max(0, visibleList.value.length - rows.value.length))

function toggle(item: TodoItem) {
  const commit = props.updateConfig
  if (!commit || !props.canEdit) return
  commit((prev) => ({
    ...prev,
    items: (prev.items || []).map((entry) =>
      entry.id === item.id
        ? { ...entry, done: !entry.done, doneAt: !entry.done ? Date.now() : undefined }
        : entry,
    ),
  }))
}

function dueTone(item: TodoItem): { text: string; tone: string } | null {
  const label = formatDueLabel(item.dueDate)
  if (!label || item.done) return null
  const tone =
    label.tone === 'overdue'
      ? 'text-rose-500'
      : label.tone === 'today'
        ? 'text-amber-500'
        : label.tone === 'soon'
          ? 'text-sky-500'
          : theme.value.muted
  return { text: label.text, tone }
}
</script>

<template>
  <div
    class="relative flex h-full w-full flex-col overflow-hidden rounded-[inherit]"
    :class="theme.shell"
  >
    <!-- 1x1：未完成计数 -->
    <div
      v-if="size === '1x1'"
      class="flex h-full w-full flex-col items-center justify-center gap-0.5 px-1 text-center"
    >
      <span class="text-2xl font-bold leading-none">{{ progress.pending }}</span>
      <span class="text-[10px] opacity-60">项待完成</span>
    </div>

    <!-- 2x1：横向摘要 + 首条待办 -->
    <div v-else-if="size === '2x1'" class="flex h-full w-full items-center gap-3 px-3.5">
      <div class="flex shrink-0 flex-col items-start">
        <div class="flex items-baseline gap-1">
          <span class="text-xl font-bold leading-none">{{ progress.pending }}</span>
          <span class="text-[10px] opacity-60">/{{ progress.total }}</span>
        </div>
        <span class="mt-1 text-[10px] opacity-55">{{ listName }}</span>
      </div>
      <div class="h-8 w-px shrink-0" :class="theme.surface" />
      <div class="min-w-0 flex-1">
        <template v-if="primary">
          <div class="flex items-center gap-1.5">
            <span
              class="h-1.5 w-1.5 shrink-0 rounded-full"
              :style="{ backgroundColor: TODO_PRIORITY_META[primary.priority].color }"
            />
            <span
              class="truncate text-xs font-medium"
              :class="primary.done ? 'line-through opacity-50' : ''"
            >
              {{ primary.text }}
            </span>
          </div>
          <div v-if="dueTone(primary)" class="mt-1 text-[10px]" :class="dueTone(primary)!.tone">
            {{ dueTone(primary)!.text }}
          </div>
          <div v-else class="mt-1 text-[10px] opacity-50">已完成 {{ progress.percent }}%</div>
        </template>
        <span v-else class="text-[11px] opacity-55">暂无待办，点击添加</span>
      </div>
    </div>

    <!-- 1x2：竖向紧凑清单 -->
    <div v-else-if="size === '1x2'" class="flex h-full w-full flex-col px-2 py-2.5">
      <div class="flex items-center justify-between px-0.5">
        <span class="text-[10px] font-semibold opacity-70">{{ listName }}</span>
        <span class="text-[10px] opacity-50">{{ progress.done }}/{{ progress.total }}</span>
      </div>
      <div class="mt-1.5 flex min-h-0 flex-1 flex-col justify-start gap-1.5">
        <button
          v-for="row in rows"
          :key="row.id"
          type="button"
          class="flex w-full items-center gap-1.5 rounded-lg px-1 py-0.5 text-left transition hover:opacity-80"
          @click.stop="toggle(row)"
        >
          <span
            class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border transition"
            :style="
              row.done
                ? { backgroundColor: theme.accent, borderColor: theme.accent }
                : { borderColor: 'currentColor', opacity: 0.45 }
            "
          >
            <Check v-if="row.done" class="h-2.5 w-2.5 text-white" :stroke-width="3.5" />
          </span>
          <span
            class="truncate text-[11px] leading-tight"
            :class="row.done ? 'line-through opacity-45' : ''"
          >
            {{ row.text }}
          </span>
        </button>
        <span v-if="rows.length === 0" class="mt-2 text-center text-[10px] opacity-50">
          暂无待办
        </span>
      </div>
    </div>

    <!-- 2x2：标准清单卡 -->
    <div v-else-if="size === '2x2'" class="flex h-full w-full flex-col p-3">
      <div class="flex items-center justify-between">
        <div class="flex min-w-0 items-center gap-1.5">
          <ListTodo class="h-3.5 w-3.5 shrink-0" :style="{ color: theme.accent }" />
          <span class="truncate text-xs font-semibold">{{ listName }}</span>
        </div>
        <span class="shrink-0 text-[10px] opacity-55">{{ progress.done }}/{{ progress.total }}</span>
      </div>

      <div class="mt-1.5 h-1 w-full overflow-hidden rounded-full" :style="{ background: theme.progressTrack }">
        <div
          class="h-full rounded-full transition-all duration-300"
          :style="{ width: `${progress.percent}%`, background: theme.accent }"
        />
      </div>

      <div class="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-hidden">
        <button
          v-for="row in rows"
          :key="row.id"
          type="button"
          class="flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left transition hover:opacity-75"
          @click.stop="toggle(row)"
        >
          <span
            class="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition"
            :style="
              row.done
                ? { backgroundColor: theme.accent, borderColor: theme.accent }
                : { borderColor: 'currentColor', opacity: 0.4 }
            "
          >
            <Check v-if="row.done" class="h-2.5 w-2.5 text-white" :stroke-width="3.5" />
          </span>
          <span
            class="min-w-0 flex-1 truncate text-[11px] leading-tight"
            :class="row.done ? 'line-through opacity-45' : ''"
          >
            {{ row.text }}
          </span>
          <span
            v-if="dueTone(row)"
            class="shrink-0 text-[9px]"
            :class="dueTone(row)!.tone"
          >
            {{ dueTone(row)!.text }}
          </span>
          <span
            v-else-if="row.priority === 'high'"
            class="shrink-0 rounded px-1 text-[9px] text-rose-500"
          >
            {{ TODO_PRIORITY_META[row.priority].short }}
          </span>
        </button>
        <span v-if="rows.length === 0" class="my-auto text-center text-[11px] opacity-50">
          暂无待办，点右下角添加
        </span>
      </div>

      <button
        type="button"
        class="mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-medium transition hover:opacity-80"
        :class="theme.surface"
        @click.stop="openModal?.()"
      >
        <Plus class="h-3 w-3" />
        添加待办
      </button>
    </div>

    <!-- 4x2：双列宽卡 -->
    <div v-else class="flex h-full w-full flex-col p-3.5">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <ListTodo class="h-4 w-4" :style="{ color: theme.accent }" />
          <span class="text-sm font-semibold">{{ listName }}</span>
          <span class="rounded-full px-1.5 py-0.5 text-[10px] opacity-70" :class="theme.surface">
            待完成 {{ progress.pending }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <div
            class="h-1.5 w-24 overflow-hidden rounded-full"
            :style="{ background: theme.progressTrack }"
          >
            <div
              class="h-full rounded-full transition-all duration-300"
              :style="{ width: `${progress.percent}%`, background: theme.accent }"
            />
          </div>
          <span class="text-[10px] opacity-55">{{ progress.percent }}%</span>
        </div>
      </div>

      <div class="mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
        <button
          v-for="row in rows"
          :key="row.id"
          type="button"
          class="flex min-w-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left transition hover:opacity-75"
          @click.stop="toggle(row)"
        >
          <span
            class="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition"
            :style="
              row.done
                ? { backgroundColor: theme.accent, borderColor: theme.accent }
                : { borderColor: 'currentColor', opacity: 0.4 }
            "
          >
            <Check v-if="row.done" class="h-2.5 w-2.5 text-white" :stroke-width="3.5" />
          </span>
          <span
            class="h-1.5 w-1.5 shrink-0 rounded-full"
            :style="{ backgroundColor: TODO_PRIORITY_META[row.priority].color }"
          />
          <span
            class="min-w-0 flex-1 truncate text-xs leading-tight"
            :class="row.done ? 'line-through opacity-45' : ''"
          >
            {{ row.text }}
          </span>
          <span v-if="dueTone(row)" class="shrink-0 text-[9px]" :class="dueTone(row)!.tone">
            {{ dueTone(row)!.text }}
          </span>
        </button>
      </div>

      <div v-if="hiddenCount > 0" class="mt-1 text-center text-[10px] opacity-45">
        还有 {{ hiddenCount }} 项待办
      </div>
    </div>
  </div>
</template>
