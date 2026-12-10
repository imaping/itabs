<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  CalendarHeart,
  ExternalLink,
  Pencil,
  Pin,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import SelectMenu from '@/components/common/SelectMenu.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import {
  computeCountdown,
  COUNTDOWN_CATEGORY_META,
  COUNTDOWN_REPEAT_LABELS,
  COUNTDOWN_THEMES,
  formatCountdownByUnit,
  sortCountdowns,
  type CountdownCategory,
  type CountdownEvent,
  type CountdownRepeat,
  type CountdownThemeId,
  type CountdownUnit,
  type CountdownWidgetConfig,
} from './countdownUtils'

const props = defineProps<{
  groupId: string
  item: WidgetItem
  config: CountdownWidgetConfig
  canEdit: boolean
  updateConfig: (patch: Partial<CountdownWidgetConfig> | ((prev: CountdownWidgetConfig) => CountdownWidgetConfig)) => void
  updateTitle: (title: string) => void
  setSize: (size: GridSize) => void
  addWidgetToGroup: (widgetId: string, options?: { size?: GridSize; title?: string; config?: Record<string, unknown> }) => void
  close: () => void
}>()

const ui = useUiStore()

const activeCategory = ref<CountdownCategory | 'all'>('all')
const statusFilter = ref<'all' | 'upcoming' | 'past'>('all')
const selectedId = ref<string>('')
const displayUnit = ref<CountdownUnit>('day')
const formMode = ref<'view' | 'create' | 'edit'>('view')

const form = reactive({
  id: '',
  title: '',
  targetDate: '',
  category: 'anniversary' as CountdownCategory,
  repeat: 'none' as CountdownRepeat,
  pinned: false,
  note: '',
})

const categorySelectOptions = (Object.keys(COUNTDOWN_CATEGORY_META) as CountdownCategory[]).map(
  (key) => ({
    value: key,
    label: COUNTDOWN_CATEGORY_META[key].label,
  }),
)

const repeatSelectOptions = (Object.keys(COUNTDOWN_REPEAT_LABELS) as CountdownRepeat[]).map((key) => ({
  value: key,
  label: COUNTDOWN_REPEAT_LABELS[key],
}))

const allSorted = computed(() => sortCountdowns(props.config.events || []))

const categoryCounts = computed(() => {
  const counts: Record<string, number> = { all: allSorted.value.length }
  for (const key of Object.keys(COUNTDOWN_CATEGORY_META)) counts[key] = 0
  for (const row of allSorted.value) {
    counts[row.event.category] = (counts[row.event.category] || 0) + 1
  }
  return counts
})

const filteredList = computed(() => {
  return allSorted.value.filter((row) => {
    if (activeCategory.value !== 'all' && row.event.category !== activeCategory.value) return false
    if (statusFilter.value === 'upcoming' && row.diffDays < 0) return false
    if (statusFilter.value === 'past' && row.diffDays >= 0) return false
    return true
  })
})

const pinnedBanner = computed(() => {
  return filteredList.value.find((row) => row.event.pinned) || null
})

const restList = computed(() => {
  if (!pinnedBanner.value) return filteredList.value
  return filteredList.value.filter((row) => row.event.id !== pinnedBanner.value!.event.id)
})

const selectedRow = computed(() => {
  return (
    allSorted.value.find((row) => row.event.id === selectedId.value) ||
    filteredList.value[0] ||
    allSorted.value[0] ||
    null
  )
})

const formattedSelectedValue = computed(() => {
  if (!selectedRow.value) return { value: '0', unitLabel: '天' }
  return formatCountdownByUnit(selectedRow.value.absDays, displayUnit.value)
})

const currentTheme = computed(() => COUNTDOWN_THEMES[props.config.theme] || COUNTDOWN_THEMES['lunar-night'])

watch(
  allSorted,
  (list) => {
    if (!selectedId.value && list[0]) {
      selectedId.value = list[0].event.id
    } else if (selectedId.value && !list.some((r) => r.event.id === selectedId.value)) {
      selectedId.value = list[0]?.event.id || ''
    }
  },
  { immediate: true },
)

function selectEvent(id: string) {
  selectedId.value = id
  formMode.value = 'view'
}

function openCreateForm() {
  if (!props.canEdit) return
  const d = new Date()
  d.setDate(d.getDate() + 30)
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  form.id = ''
  form.title = ''
  form.targetDate = iso
  form.category = activeCategory.value === 'all' ? 'anniversary' : activeCategory.value
  form.repeat = 'none'
  form.pinned = false
  form.note = ''
  formMode.value = 'create'
}

function openEditForm(ev: CountdownEvent) {
  if (!props.canEdit) return
  form.id = ev.id
  form.title = ev.title
  form.targetDate = ev.targetDate
  form.category = ev.category
  form.repeat = ev.repeat
  form.pinned = ev.pinned
  form.note = ev.note || ''
  formMode.value = 'edit'
}

function saveForm() {
  if (!props.canEdit) return
  const title = form.title.trim()
  if (!title) {
    ui.notify('请输入事件名称', 'error')
    return
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.targetDate)) {
    ui.notify('请选择有效的目标日期', 'error')
    return
  }

  const nextEvent: CountdownEvent = {
    id: formMode.value === 'edit' && form.id ? form.id : `cd-${crypto.randomUUID().slice(0, 8)}`,
    title: title.slice(0, 40),
    targetDate: form.targetDate,
    category: form.category,
    repeat: form.repeat,
    pinned: form.pinned,
    note: form.note.trim().slice(0, 120) || undefined,
  }

  props.updateConfig((prev) => {
    const existing = [...(prev.events || [])]
    if (formMode.value === 'edit') {
      const idx = existing.findIndex((e) => e.id === nextEvent.id)
      if (idx !== -1) existing[idx] = nextEvent
      else existing.push(nextEvent)
    } else {
      existing.unshift(nextEvent)
    }
    return { ...prev, events: existing, standalone: existing.length === 1 ? prev.standalone : false }
  })

  const wasEdit = formMode.value === 'edit'
  selectedId.value = nextEvent.id
  formMode.value = 'view'
  ui.notify(wasEdit ? '已保存修改' : `已新建「${nextEvent.title}」`, 'success', 1600)
}

function togglePin(ev: CountdownEvent) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    events: (prev.events || []).map((item) =>
      item.id === ev.id ? { ...item, pinned: !item.pinned } : item,
    ),
  }))
}

function deleteEvent(ev: CountdownEvent) {
  if (!props.canEdit) return
  props.updateConfig((prev) => ({
    ...prev,
    events: (prev.events || []).filter((item) => item.id !== ev.id),
  }))
  formMode.value = 'view'
  ui.notify(`已删除「${ev.title}」`, 'info', 1600)
}

function pickTheme(themeId: CountdownThemeId) {
  if (!props.canEdit) return
  props.updateConfig({ theme: themeId })
}

function spawnStandaloneWidget(ev: CountdownEvent) {
  if (!props.canEdit) return
  props.addWidgetToGroup('countdown', {
    size: '2x1',
    title: ev.title,
    config: {
      theme: props.config.theme,
      standalone: true,
      events: [{ ...ev, pinned: true }],
    },
  })
  ui.notify(`已将「${ev.title}」生成独立桌面组件`, 'success')
}

const formPreview = computed(() => {
  if (!form.targetDate) return null
  return computeCountdown({
    id: 'preview',
    title: form.title || '新事件',
    targetDate: form.targetDate,
    category: form.category,
    repeat: form.repeat,
    pinned: form.pinned,
  })
})
</script>

<template>
  <div class="glass-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[inherit]">
    <!-- 顶栏 -->
    <header class="ui-border flex items-center justify-between border-b px-5 py-3.5">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
          <CalendarHeart class="h-4 w-4" />
        </div>
        <div>
          <h2 class="ui-text text-sm font-semibold">倒数日与纪念日</h2>
          <p class="ui-text-muted text-[11px]">记录重要日期、支持循环提醒与一键生成桌面独立组件</p>
        </div>
      </div>

      <button
        type="button"
        class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-xl"
        aria-label="关闭倒数日弹窗"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </header>

    <!-- 三栏主体（复刻 go.itab.link） -->
    <div class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
      <!-- 左栏：分类 + 主题背景 -->
      <aside class="ui-border flex flex-col justify-between gap-4 border-b p-4 md:col-span-3 md:border-r md:border-b-0">
        <div class="space-y-1">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition"
            :class="activeCategory === 'all' ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
            @click="activeCategory = 'all'"
          >
            <span>全部分类</span>
            <span class="opacity-75">{{ categoryCounts.all }}</span>
          </button>

          <button
            v-for="(meta, key) in COUNTDOWN_CATEGORY_META"
            :key="key"
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition"
            :class="activeCategory === key ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
            @click="activeCategory = key as CountdownCategory"
          >
            <span class="flex items-center gap-2">
              <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: meta.color }" />
              <span>{{ meta.label }}</span>
            </span>
            <span class="opacity-75">{{ categoryCounts[key] || 0 }}</span>
          </button>
        </div>

        <!-- 卡片主题切换 -->
        <div v-if="canEdit" class="ui-surface space-y-2 rounded-2xl p-3">
          <div class="ui-text-muted text-[11px] font-medium">卡片主题背景</div>
          <div class="grid grid-cols-5 gap-1.5">
            <button
              v-for="(t, tid) in COUNTDOWN_THEMES"
              :key="tid"
              type="button"
              :title="t.name"
              class="h-7 w-full rounded-lg border transition hover:scale-105"
              :class="
                config.theme === tid
                  ? 'border-[var(--accent-color)] ring-2 ring-[var(--accent-ring)]'
                  : 'border-white/20'
              "
              :style="{ background: t.background }"
              @click="pickTheme(tid as CountdownThemeId)"
            />
          </div>
        </div>
      </aside>

      <!-- 中栏：状态筛选 + 置顶横幅 + 事件列表 -->
      <section class="ui-border flex min-h-0 flex-col gap-3 border-b p-4 md:col-span-5 md:border-r md:border-b-0">
        <div class="flex items-center justify-between gap-2">
          <div class="ui-surface flex rounded-xl p-0.5 text-xs">
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 transition"
              :class="statusFilter === 'all' ? 'ui-btn-accent font-medium' : 'ui-text-secondary'"
              @click="statusFilter = 'all'"
            >
              全部
            </button>
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 transition"
              :class="statusFilter === 'upcoming' ? 'ui-btn-accent font-medium' : 'ui-text-secondary'"
              @click="statusFilter = 'upcoming'"
            >
              即将到来
            </button>
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 transition"
              :class="statusFilter === 'past' ? 'ui-btn-accent font-medium' : 'ui-text-secondary'"
              @click="statusFilter = 'past'"
            >
              已过去
            </button>
          </div>

          <button
            v-if="canEdit"
            type="button"
            class="ui-btn-accent flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
            @click="openCreateForm"
          >
            <Plus class="h-3.5 w-3.5" />
            新建
          </button>
        </div>

        <!-- 置顶横幅卡片 -->
        <button
          v-if="pinnedBanner"
          type="button"
          class="relative flex w-full items-center justify-between overflow-hidden rounded-2xl border p-4 text-left text-white shadow-md transition hover:brightness-110"
          :class="selectedRow?.event.id === pinnedBanner.event.id && formMode === 'view' ? 'border-[var(--accent-color)] ring-2 ring-[var(--accent-ring)]' : 'border-white/20'"
          :style="{ background: currentTheme.background }"
          @click="selectEvent(pinnedBanner.event.id)"
        >
          <div class="min-w-0 pr-3">
            <div class="flex items-center gap-1.5 text-[11px] text-amber-300">
              <Pin class="h-3 w-3" />
              <span>置顶 · {{ COUNTDOWN_CATEGORY_META[pinnedBanner.event.category].label }}</span>
            </div>
            <div class="mt-1 truncate text-base font-semibold">{{ pinnedBanner.event.title }}</div>
            <div class="mt-1 text-[11px] text-white/70">目标日 {{ pinnedBanner.effectiveIso }}</div>
          </div>
          <div class="shrink-0 text-right">
            <div class="text-[11px] text-white/70">{{ pinnedBanner.statusLabel }}</div>
            <div class="text-3xl font-bold leading-none">{{ pinnedBanner.absDays }}</div>
            <div class="mt-0.5 text-[10px] text-white/70">天</div>
          </div>
        </button>

        <!-- 普通列表 -->
        <div class="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
          <button
            v-for="row in restList"
            :key="row.event.id"
            type="button"
            class="ui-surface flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition hover:border-[var(--accent-ring)]"
            :class="selectedRow?.event.id === row.event.id && formMode === 'view' ? 'ui-accent-soft' : ''"
            @click="selectEvent(row.event.id)"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span
                  class="h-2 w-2 shrink-0 rounded-full"
                  :style="{ backgroundColor: COUNTDOWN_CATEGORY_META[row.event.category].color }"
                />
                <span class="ui-text truncate text-sm font-medium">{{ row.event.title }}</span>
              </div>
              <div class="ui-text-muted mt-0.5 flex items-center gap-2 text-[11px]">
                <span>{{ row.effectiveIso }}</span>
                <span v-if="row.event.repeat !== 'none'" class="flex items-center gap-0.5">
                  <Repeat class="h-2.5 w-2.5" />
                  {{ COUNTDOWN_REPEAT_LABELS[row.event.repeat] }}
                </span>
              </div>
            </div>
            <div class="shrink-0 text-right">
              <span class="ui-text text-lg font-bold">{{ row.absDays }}</span>
              <span class="ui-text-muted ml-0.5 text-[11px]">
                {{ row.status === 'past' ? '天前' : '天' }}
              </span>
            </div>
          </button>

          <div
            v-if="filteredList.length === 0"
            class="ui-text-muted py-12 text-center text-xs"
          >
            当前筛选条件下暂无倒数日事件
          </div>
        </div>
      </section>

      <!-- 右栏：详情展示 / 新建编辑表单 -->
      <aside class="flex flex-col justify-between gap-4 p-4 md:col-span-4">
        <!-- 新建 / 编辑表单 -->
        <form v-if="formMode !== 'view'" class="space-y-3" @submit.prevent="saveForm">
          <div class="flex items-center justify-between">
            <h3 class="ui-text text-sm font-semibold">
              {{ formMode === 'create' ? '新建倒数日' : '编辑倒数日' }}
            </h3>
            <button
              type="button"
              class="ui-text-muted text-xs hover:underline"
              @click="formMode = 'view'"
            >
              取消
            </button>
          </div>

          <div>
            <label class="ui-text-secondary mb-1 block text-xs">事件名称</label>
            <input
              v-model="form.title"
              type="text"
              maxlength="40"
              placeholder="例如：结婚纪念日、发薪日、考试"
              class="ui-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label class="ui-text-secondary mb-1 block text-xs">目标日期</label>
            <DatePicker v-model="form.targetDate" class="w-full" />
            <p v-if="formPreview" class="ui-text-muted mt-1 text-[11px]">
              预览：{{ formPreview.statusLabel }} {{ formPreview.absDays }} 天（{{ formPreview.effectiveIso }}）
            </p>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="ui-text-secondary mb-1 block text-xs">分类</label>
              <SelectMenu
                v-model="form.category"
                :options="categorySelectOptions"
                size="md"
                class="w-full"
              />
            </div>
            <div>
              <label class="ui-text-secondary mb-1 block text-xs">重复规则</label>
              <SelectMenu v-model="form.repeat" :options="repeatSelectOptions" size="md" class="w-full" />
            </div>
          </div>

          <div>
            <label class="ui-text-secondary mb-1 block text-xs">备注（可选）</label>
            <textarea
              v-model="form.note"
              rows="2"
              maxlength="120"
              placeholder="写一句提醒或纪念语..."
              class="ui-input w-full resize-none rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <label class="flex cursor-pointer items-center gap-2 text-xs">
            <input v-model="form.pinned" type="checkbox" class="h-4 w-4 rounded" />
            <span class="ui-text-secondary">置顶此事件（优先展示在卡片首位）</span>
          </label>

          <button type="submit" class="ui-btn-accent w-full rounded-xl py-2.5 text-xs font-medium">
            {{ formMode === 'create' ? '确认添加' : '保存修改' }}
          </button>
        </form>

        <!-- 事件详情面板 -->
        <template v-else-if="selectedRow">
          <div class="space-y-4">
            <!-- 视觉大卡 -->
            <div
              class="rounded-2xl border border-white/15 p-5 text-center text-white shadow-lg"
              :style="{ background: currentTheme.background }"
            >
              <div class="text-xs text-white/75">{{ selectedRow.event.title }}</div>
              <div class="mt-2 flex items-baseline justify-center gap-1.5">
                <span class="text-xs text-white/75">{{ selectedRow.statusLabel }}</span>
                <span class="text-5xl font-bold leading-none">{{ formattedSelectedValue.value }}</span>
                <span class="text-sm text-white/85">{{ formattedSelectedValue.unitLabel }}</span>
              </div>
              <div class="mt-3 text-[11px] text-white/70">目标日：{{ selectedRow.effectiveIso }}</div>
            </div>

            <!-- 单位切换（日 / 周 / 月 / 年） -->
            <div class="ui-surface grid grid-cols-4 gap-1 rounded-xl p-1 text-xs">
              <button
                v-for="u in ([
                  { id: 'day', label: '日' },
                  { id: 'week', label: '周' },
                  { id: 'month', label: '月' },
                  { id: 'year', label: '年' },
                ] as Array<{ id: CountdownUnit; label: string }>)"
                :key="u.id"
                type="button"
                class="rounded-lg py-1.5 font-medium transition"
                :class="displayUnit === u.id ? 'ui-btn-accent' : 'ui-text-secondary hover:opacity-80'"
                @click="displayUnit = u.id"
              >
                {{ u.label }}
              </button>
            </div>

            <!-- 元信息 -->
            <div class="ui-surface space-y-2.5 rounded-2xl p-3.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="ui-text-muted">分类</span>
                <span class="ui-text font-medium">
                  {{ COUNTDOWN_CATEGORY_META[selectedRow.event.category].label }}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span class="ui-text-muted">重复规则</span>
                <span class="ui-text font-medium">
                  {{ COUNTDOWN_REPEAT_LABELS[selectedRow.event.repeat] }}
                </span>
              </div>
              <div v-if="selectedRow.event.note" class="ui-border border-t pt-2">
                <div class="ui-text-muted mb-1">备注</div>
                <p class="ui-text-secondary leading-relaxed">{{ selectedRow.event.note }}</p>
              </div>
            </div>

            <!-- 快捷操作（置顶 + 生成独立组件） -->
            <div v-if="canEdit" class="space-y-2">
              <button
                type="button"
                class="ui-btn-secondary flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium"
                @click="togglePin(selectedRow.event)"
              >
                <span class="flex items-center gap-2">
                  <Pin class="h-3.5 w-3.5" :class="selectedRow.event.pinned ? 'text-amber-500' : ''" />
                  <span>{{ selectedRow.event.pinned ? '取消置顶' : '设为置顶事件' }}</span>
                </span>
                <span class="ui-text-muted text-[11px]">{{ selectedRow.event.pinned ? '已置顶' : '未置顶' }}</span>
              </button>

              <button
                type="button"
                class="ui-btn-secondary flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium"
                @click="spawnStandaloneWidget(selectedRow.event)"
              >
                <span class="flex items-center gap-2">
                  <ExternalLink class="h-3.5 w-3.5 text-indigo-400" />
                  <span>此事件生成独立组件</span>
                </span>
                <span class="ui-text-muted text-[11px]">2×1</span>
              </button>
            </div>
          </div>

          <div v-if="canEdit" class="flex items-center gap-2 pt-2">
            <button
              type="button"
              class="ui-btn-secondary flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
              @click="openEditForm(selectedRow.event)"
            >
              <Pencil class="h-3.5 w-3.5" />
              编辑
            </button>
            <button
              type="button"
              class="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 py-2 text-xs font-medium text-rose-500 transition hover:bg-rose-500/25 dark:text-rose-300"
              @click="deleteEvent(selectedRow.event)"
            >
              <Trash2 class="h-3.5 w-3.5" />
              删除
            </button>
          </div>
        </template>

        <div v-else class="ui-text-muted my-auto text-center text-xs">
          选择一个事件查看详情，或点击「新建」创建倒数日
        </div>
      </aside>
    </div>
  </div>
</template>
