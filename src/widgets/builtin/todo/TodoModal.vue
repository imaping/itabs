<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Check,
  CheckCheck,
  Flag,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import SelectMenu from '@/components/common/SelectMenu.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import {
  createTodoItem,
  cyclePriority,
  filterTodos,
  formatDueLabel,
  sortTodos,
  TODO_ALL_LIST_ID,
  TODO_LIST_COLORS,
  TODO_MAX_ITEMS,
  TODO_PRIORITY_META,
  TODO_SORT_LABELS,
  TODO_THEMES,
  todoProgress,
  type TodoItem,
  type TodoList,
  type TodoSortMode,
  type TodoThemeId,
  type TodoWidgetConfig,
} from './todoUtils'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: TodoWidgetConfig
  canEdit: boolean
  updateConfig: (
    patch: Partial<TodoWidgetConfig> | ((prev: TodoWidgetConfig) => TodoWidgetConfig),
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

const newText = ref('')
const editingId = ref('')
const editingText = ref('')
const editingDue = ref('')
const addingList = ref(false)
const newListName = ref('')
const listTitleDraft = ref('')

const lists = computed<TodoList[]>(() => props.config.lists || [])
const activeListId = computed(() => props.config.activeListId || TODO_ALL_LIST_ID)

const isAllScope = computed(() => activeListId.value === TODO_ALL_LIST_ID)
const currentList = computed(
  () => lists.value.find((l) => l.id === activeListId.value) ?? null,
)

const scopedItems = computed(() => filterTodos(props.config.items || [], activeListId.value))
const visibleItems = computed(() => {
  const scoped = props.config.showCompleted
    ? scopedItems.value
    : scopedItems.value.filter((item) => !item.done)
  return sortTodos(scoped, props.config.sortMode)
})
const progress = computed(() => todoProgress(scopedItems.value))

/** 新建待办默认归属：处于「全部」时落到第一个分组 */
const targetListId = computed(() => {
  if (!isAllScope.value) return activeListId.value
  return lists.value[0]?.id ?? ''
})

const sortOptions: Array<{ value: TodoSortMode; label: string }> = (
  Object.keys(TODO_SORT_LABELS) as TodoSortMode[]
).map((key) => ({ value: key, label: TODO_SORT_LABELS[key] }))

const themeOptions = Object.keys(TODO_THEMES) as TodoThemeId[]

function countFor(listId: string): number {
  const items = filterTodos(props.config.items || [], listId)
  return items.filter((item) => !item.done).length
}

function selectList(listId: string) {
  editingId.value = ''
  props.updateConfig({ activeListId: listId })
  listTitleDraft.value = ''
}

function addItem() {
  if (!props.canEdit) return
  const text = newText.value.trim()
  if (!text) return
  const listId = targetListId.value
  if (!listId) {
    ui.notify('请先创建一个分组', 'error')
    return
  }
  if ((props.config.items || []).length >= TODO_MAX_ITEMS) {
    ui.notify('待办数量已达上限，请先清理已完成条目', 'error')
    return
  }
  const next = createTodoItem(text, listId)
  props.updateConfig((prev) => ({ ...prev, items: [...(prev.items || []), next] }))
  newText.value = ''
}

function toggle(item: TodoItem) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    items: (prev.items || []).map((entry) =>
      entry.id === item.id
        ? { ...entry, done: !entry.done, doneAt: !entry.done ? Date.now() : undefined }
        : entry,
    ),
  }))
}

function removeItem(item: TodoItem) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    items: (prev.items || []).filter((entry) => entry.id !== item.id),
  }))
  if (editingId.value === item.id) editingId.value = ''
  ui.notify('已删除待办', 'info', 1500)
}

function movePriority(item: TodoItem) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    items: (prev.items || []).map((entry) =>
      entry.id === item.id ? { ...entry, priority: cyclePriority(entry.priority) } : entry,
    ),
  }))
}

function startEdit(item: TodoItem) {
  if (!props.canEdit) return
  editingId.value = item.id
  editingText.value = item.text
  editingDue.value = item.dueDate || ''
}

function commitEdit(item: TodoItem) {
  const text = editingText.value.trim()
  if (!text) {
    ui.notify('待办内容不能为空', 'error')
    return
  }
  props.updateConfig((prev) => ({
    ...prev,
    items: (prev.items || []).map((entry) =>
      entry.id === item.id
        ? { ...entry, text: text.slice(0, 120), dueDate: editingDue.value || undefined }
        : entry,
    ),
  }))
  editingId.value = ''
}

function clearCompleted() {
  if (!props.canEdit) return
  const scopeItems = scopedItems.value.filter((item) => item.done)
  if (scopeItems.length === 0) {
    ui.notify('当前分组没有已完成的待办', 'info', 1600)
    return
  }
  const doneIds = new Set(scopeItems.map((item) => item.id))
  props.updateConfig((prev) => ({
    ...prev,
    items: (prev.items || []).filter((entry) => !doneIds.has(entry.id)),
  }))
  ui.notify(`已清理 ${doneIds.size} 项已完成待办`, 'success', 1800)
}

function startAddList() {
  if (!props.canEdit) return
  addingList.value = true
  newListName.value = ''
}

function confirmAddList() {
  const name = newListName.value.trim()
  if (!name) {
    addingList.value = false
    return
  }
  const id = `list-${crypto.randomUUID().slice(0, 8)}`
  const color = TODO_LIST_COLORS[lists.value.length % TODO_LIST_COLORS.length]
  props.updateConfig((prev) => ({
    ...prev,
    lists: [...(prev.lists || []), { id, name: name.slice(0, 16), color }],
    activeListId: id,
  }))
  addingList.value = false
  newListName.value = ''
}

function renameCurrentList() {
  const list = currentList.value
  if (!props.canEdit || !list) return
  const name = listTitleDraft.value.trim()
  if (!name) {
    listTitleDraft.value = ''
    return
  }
  props.updateConfig((prev) => ({
    ...prev,
    lists: (prev.lists || []).map((entry) =>
      entry.id === list.id ? { ...entry, name: name.slice(0, 16) } : entry,
    ),
  }))
  listTitleDraft.value = ''
  ui.notify('分组已重命名', 'success', 1500)
}

function removeList(list: TodoList) {
  if (!props.canEdit) return
  if (lists.value.length <= 1) {
    ui.notify('至少保留一个分组', 'error')
    return
  }
  const fallback = lists.value.find((l) => l.id !== list.id)
  if (!fallback) return
  props.updateConfig((prev) => ({
    ...prev,
    lists: (prev.lists || []).filter((entry) => entry.id !== list.id),
    items: (prev.items || []).map((entry) =>
      entry.listId === list.id ? { ...entry, listId: fallback.id } : entry,
    ),
    activeListId: prev.activeListId === list.id ? fallback.id : prev.activeListId,
  }))
  ui.notify(`已删除分组「${list.name}」，其待办已移入「${fallback.name}」`, 'info', 2200)
}

function pickTheme(theme: TodoThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme })
}

function dueBadge(item: TodoItem): { text: string; cls: string } | null {
  const label = formatDueLabel(item.dueDate)
  if (!label) return null
  const cls =
    label.tone === 'overdue'
      ? 'bg-rose-500/12 text-rose-500 dark:text-rose-300'
      : label.tone === 'today'
        ? 'bg-amber-500/12 text-amber-600 dark:text-amber-300'
        : label.tone === 'soon'
          ? 'bg-sky-500/12 text-sky-600 dark:text-sky-300'
          : 'ui-text-muted'
  return { text: label.text, cls }
}

const emptyHint = computed(() =>
  props.config.showCompleted
    ? '当前分组还没有待办，输入内容后回车即可添加'
    : '当前分组没有未完成的待办',
)
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
          <ListTodo class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">待办事项</h2>
          <p class="ui-text-muted text-[11px]">
            共 {{ progress.total }} 项 · 已完成 {{ progress.done }} 项 · 待完成 {{ progress.pending }} 项
          </p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭待办弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
      <!-- 左栏：分组与显示设置 -->
      <aside class="ui-border flex flex-col gap-3 overflow-y-auto border-b p-4 md:col-span-3 md:border-r md:border-b-0">
        <button
          type="button"
          class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition"
          :class="isAllScope ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
          @click="selectList(TODO_ALL_LIST_ID)"
        >
          <span>全部待办</span>
          <span class="opacity-75">{{ countFor(TODO_ALL_LIST_ID) }}</span>
        </button>

        <div class="space-y-1">
          <div
            v-for="list in lists"
            :key="list.id"
            class="group flex items-center gap-1 rounded-xl"
            :class="activeListId === list.id ? 'ui-accent-soft' : ''"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition hover:opacity-85"
              :class="activeListId === list.id ? 'ui-text' : 'ui-text-secondary'"
              @click="selectList(list.id)"
            >
              <span class="h-2 w-2 shrink-0 rounded-full" :style="{ backgroundColor: list.color }" />
              <span class="truncate">{{ list.name }}</span>
            </button>
            <span class="ui-text-muted shrink-0 pr-1 text-[11px]">{{ countFor(list.id) }}</span>
            <button
              v-if="canEdit && activeListId === list.id"
              type="button"
              class="ui-icon-btn mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
              aria-label="删除分组"
              @click="removeList(list)"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          </div>
        </div>

        <form v-if="addingList" class="flex items-center gap-1.5" @submit.prevent="confirmAddList">
          <input
            v-model="newListName"
            type="text"
            maxlength="16"
            placeholder="分组名称"
            class="ui-input min-w-0 flex-1 rounded-lg px-2 py-1.5 text-xs"
          />
          <button type="submit" class="ui-btn-accent shrink-0 rounded-lg px-2 py-1.5 text-xs">确定</button>
        </form>
        <button
          v-else-if="canEdit"
          type="button"
          class="ui-btn-secondary flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-medium"
          @click="startAddList"
        >
          <Plus class="h-3.5 w-3.5" />
          新建分组
        </button>

        <div v-if="canEdit" class="ui-surface space-y-3 rounded-2xl p-3">
          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">排序方式</div>
            <SelectMenu
              :model-value="config.sortMode"
              :options="sortOptions"
              size="sm"
              class="w-full"
              @update:modelValue="updateConfig({ sortMode: $event as TodoSortMode })"
            />
          </div>

          <label class="flex cursor-pointer items-center justify-between text-xs">
            <span class="ui-text-secondary">显示已完成</span>
            <input
              type="checkbox"
              class="h-4 w-4 rounded"
              :checked="config.showCompleted"
              @change="updateConfig({ showCompleted: !config.showCompleted })"
            />
          </label>

          <div>
            <div class="ui-text-muted mb-1.5 text-[11px] font-medium">卡片风格</div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="tid in themeOptions"
                :key="tid"
                type="button"
                class="h-7 rounded-lg border text-[10px] font-medium transition hover:scale-105"
                :class="
                  config.theme === tid
                    ? 'border-[var(--accent-color)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-[var(--ui-divider)]'
                "
                :style="{ background: tid === 'ink' ? '#0f172a' : '#ffffff', color: tid === 'ink' ? '#e2e8f0' : '#334155' }"
                @click="pickTheme(tid)"
              >
                {{ TODO_THEMES[tid].name }}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <!-- 右栏：待办清单 -->
      <section class="flex min-h-0 flex-col gap-3 p-4 md:col-span-9">
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <h3 class="ui-text truncate text-sm font-semibold">
              {{ isAllScope ? '全部待办' : currentList?.name }}
            </h3>
            <span class="ui-text-muted text-[11px]">
              {{ progress.done }}/{{ progress.total }}
            </span>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            <button
              v-if="canEdit && currentList && !isAllScope"
              type="button"
              class="ui-btn-secondary flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium"
              @click="listTitleDraft = listTitleDraft || currentList.name"
            >
              <Pencil class="h-3 w-3" />
              重命名
            </button>
            <button
              v-if="canEdit"
              type="button"
              class="ui-btn-secondary flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium"
              @click="clearCompleted"
            >
              <CheckCheck class="h-3 w-3" />
              清理已完成
            </button>
          </div>
        </div>

        <form
          v-if="listTitleDraft && currentList && !isAllScope"
          class="flex items-center gap-1.5"
          @submit.prevent="renameCurrentList"
        >
          <input
            v-model="listTitleDraft"
            type="text"
            maxlength="16"
            class="ui-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs"
          />
          <button type="submit" class="ui-btn-accent rounded-lg px-2.5 py-1.5 text-xs">保存</button>
          <button
            type="button"
            class="ui-btn-secondary rounded-lg px-2.5 py-1.5 text-xs"
            @click="listTitleDraft = ''"
          >
            取消
          </button>
        </form>

        <!-- 快速添加 -->
        <form v-if="canEdit" class="flex items-center gap-2" @submit.prevent="addItem">
          <input
            v-model="newText"
            type="text"
            maxlength="120"
            placeholder="添加一项待办，回车确认…"
            class="ui-input min-w-0 flex-1 rounded-xl px-3 py-2 text-sm"
          />
          <button type="submit" class="ui-btn-accent flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-medium">
            <Plus class="h-3.5 w-3.5" />
            添加
          </button>
        </form>

        <!-- 清单 -->
        <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          <div
            v-for="todo in visibleItems"
            :key="todo.id"
            class="ui-surface flex items-center gap-2.5 rounded-xl px-3 py-2.5"
          >
            <button
              type="button"
              class="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border transition"
              :class="todo.done ? 'border-transparent bg-indigo-500 text-white' : 'ui-border'"
              :aria-label="todo.done ? '标记为未完成' : '标记为已完成'"
              @click="toggle(todo)"
            >
              <Check v-if="todo.done" class="h-3 w-3" :stroke-width="3.5" />
            </button>

            <div v-if="editingId !== todo.id" class="min-w-0 flex-1">
              <div
                class="ui-text cursor-text truncate text-sm"
                :class="todo.done ? 'line-through opacity-55' : ''"
                @click="startEdit(todo)"
              >
                {{ todo.text }}
              </div>
              <div class="mt-1 flex items-center gap-1.5">
                <span
                  class="rounded px-1 py-0.5 text-[10px] font-medium"
                  :style="{
                    backgroundColor: `${TODO_PRIORITY_META[todo.priority].color}1f`,
                    color: TODO_PRIORITY_META[todo.priority].color,
                  }"
                >
                  {{ TODO_PRIORITY_META[todo.priority].label }}
                </span>
                <span
                  v-if="dueBadge(todo)"
                  class="rounded px-1 py-0.5 text-[10px]"
                  :class="dueBadge(todo)!.cls"
                >
                  {{ dueBadge(todo)!.text }}
                </span>
                <span class="ui-text-muted text-[10px]">
                  {{ lists.find((l) => l.id === todo.listId)?.name ?? '' }}
                </span>
              </div>
            </div>

            <!-- 行内编辑 -->
            <div v-else class="flex min-w-0 flex-1 flex-col gap-1.5">
              <input
                v-model="editingText"
                type="text"
                maxlength="120"
                class="ui-input w-full rounded-lg px-2 py-1 text-sm"
                @keydown.enter.prevent="commitEdit(todo)"
                @keydown.esc="editingId = ''"
              />
              <div class="flex items-center gap-1.5">
                <DatePicker v-model="editingDue" class="min-w-0 flex-1" />
                <button
                  type="button"
                  class="ui-btn-secondary shrink-0 rounded-lg px-2 py-1 text-[11px]"
                  @click="editingDue = ''"
                >
                  清除截止
                </button>
                <button
                  type="button"
                  class="ui-btn-accent shrink-0 rounded-lg px-2 py-1 text-[11px]"
                  @click="commitEdit(todo)"
                >
                  保存
                </button>
                <button
                  type="button"
                  class="ui-btn-secondary shrink-0 rounded-lg px-2 py-1 text-[11px]"
                  @click="editingId = ''"
                >
                  取消
                </button>
              </div>
            </div>

            <div v-if="editingId !== todo.id" class="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                class="ui-icon-btn flex h-7 w-7 items-center justify-center rounded-lg"
                aria-label="切换优先级"
                @click="movePriority(todo)"
              >
                <Flag
                  class="h-3.5 w-3.5"
                  :style="{ color: TODO_PRIORITY_META[todo.priority].color }"
                />
              </button>
              <button
                type="button"
                class="ui-icon-btn flex h-7 w-7 items-center justify-center rounded-lg"
                aria-label="编辑待办"
                @click="startEdit(todo)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="ui-icon-btn flex h-7 w-7 items-center justify-center rounded-lg text-rose-500"
                aria-label="删除待办"
                @click="removeItem(todo)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div v-if="visibleItems.length === 0" class="ui-text-muted py-12 text-center text-xs">
            {{ emptyHint }}
          </div>
        </div>

        <p class="ui-text-muted text-[11px]">
          提示：卡片上可直接勾选完成；点击卡片右上角图标或卡片空白处打开此面板。
        </p>
      </section>
    </div>
  </div>
</template>
