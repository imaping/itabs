<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    disabled?: boolean
  }>(),
  {
    placeholder: '选择日期',
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

defineOptions({ inheritAttrs: false })

const WEEK_HEADERS = ['一', '二', '三', '四', '五', '六', '日']
const PANEL_WIDTH = 264

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function parseIso(value: string): Date | null {
  const matched = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value.trim())
  if (!matched) return null
  const year = Number(matched[1])
  const month = Number(matched[2])
  const day = Number(matched[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

const todayIso = formatIso(new Date())

const triggerRef = ref<HTMLDivElement | null>(null)
const panelRef = ref<HTMLDivElement | null>(null)
const open = ref(false)
const draft = ref(props.modelValue)
const panelStyle = ref<CSSProperties>({})
const viewYear = ref(new Date().getFullYear())
const viewMonth = ref(new Date().getMonth())

const viewTitle = computed(() => `${viewYear.value}年${viewMonth.value + 1}月`)

interface DayCell {
  key: string
  iso: string
  day: number
  inMonth: boolean
  isToday: boolean
  isWeekend: boolean
}

const cells = computed<DayCell[]>(() => {
  const firstDay = new Date(viewYear.value, viewMonth.value, 1)
  const leading = (firstDay.getDay() + 6) % 7
  const list: DayCell[] = []
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(viewYear.value, viewMonth.value, 1 - leading + i)
    const iso = formatIso(date)
    const weekday = date.getDay()
    list.push({
      key: iso,
      iso,
      day: date.getDate(),
      inMonth: date.getMonth() === viewMonth.value,
      isToday: iso === todayIso,
      isWeekend: weekday === 0 || weekday === 6,
    })
  }
  return list
})

function updatePosition() {
  const el = triggerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const gap = 6
  const edge = 8
  const panelHeight = 300
  const spaceBelow = window.innerHeight - rect.bottom - gap - edge
  const spaceAbove = rect.top - gap - edge
  const openUp = spaceBelow < panelHeight && spaceAbove > spaceBelow
  panelStyle.value = {
    left: `${Math.max(edge, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - edge))}px`,
    maxHeight: `${Math.max(180, Math.min(352, openUp ? spaceAbove : spaceBelow))}px`,
    ...(openUp
      ? { bottom: `${window.innerHeight - rect.top + gap}px` }
      : { top: `${rect.bottom + gap}px` }),
  }
}

function syncViewFromValue() {
  const parsed = parseIso(draft.value) ?? parseIso(props.modelValue) ?? new Date()
  viewYear.value = parsed.getFullYear()
  viewMonth.value = parsed.getMonth()
}

function openPanel() {
  if (props.disabled || open.value) return
  syncViewFromValue()
  updatePosition()
  open.value = true
}

function closePanel() {
  open.value = false
}

function togglePanel() {
  if (open.value) closePanel()
  else openPanel()
}

function commitDraft() {
  const parsed = parseIso(draft.value)
  if (!parsed) {
    draft.value = props.modelValue
    return
  }
  const iso = formatIso(parsed)
  draft.value = iso
  if (iso !== props.modelValue) emit('update:modelValue', iso)
}

function selectDate(iso: string) {
  draft.value = iso
  emit('update:modelValue', iso)
  closePanel()
}

function shiftMonth(step: number) {
  const next = new Date(viewYear.value, viewMonth.value + step, 1)
  viewYear.value = next.getFullYear()
  viewMonth.value = next.getMonth()
}

function goToday() {
  const now = new Date()
  viewYear.value = now.getFullYear()
  viewMonth.value = now.getMonth()
  selectDate(todayIso)
}

function clearDate() {
  draft.value = ''
  emit('update:modelValue', '')
  closePanel()
}

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (triggerRef.value?.contains(target)) return
  if (panelRef.value?.contains(target)) return
  closePanel()
}

function onViewportChange() {
  if (open.value) updatePosition()
}

watch(
  () => props.modelValue,
  (value) => {
    draft.value = value
  },
)

watch(open, (value) => {
  if (value) {
    window.addEventListener('pointerdown', onDocumentPointerDown, true)
    window.addEventListener('scroll', onViewportChange, true)
    window.addEventListener('resize', onViewportChange)
  } else {
    window.removeEventListener('pointerdown', onDocumentPointerDown, true)
    window.removeEventListener('scroll', onViewportChange, true)
    window.removeEventListener('resize', onViewportChange)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
})
</script>

<template>
  <div
    ref="triggerRef"
    v-bind="$attrs"
    class="ui-input flex items-center gap-1.5 rounded-xl px-3 py-2 transition focus-within:border-[var(--accent-color)] focus-within:shadow-[0_0_0_2px_var(--accent-soft)]"
    :class="disabled ? 'cursor-not-allowed opacity-50' : ''"
  >
    <input
      v-model="draft"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      spellcheck="false"
      class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--ui-text-muted)]"
      :placeholder="placeholder"
      :disabled="disabled"
      @click="openPanel"
      @input="closePanel"
      @blur="commitDraft"
      @keydown.enter.prevent="commitDraft(); closePanel()"
      @keydown.esc="closePanel"
    />
    <button
      type="button"
      class="ui-text-muted shrink-0 transition hover:text-[var(--ui-text)]"
      :disabled="disabled"
      aria-label="打开日期选择"
      @click="togglePanel"
    >
      <CalendarDays class="h-4 w-4" />
    </button>
  </div>

  <Teleport to="body">
    <Transition name="date-pop">
      <div
        v-if="open"
        ref="panelRef"
        class="glass-panel fixed z-[130] overflow-y-auto overscroll-contain rounded-2xl p-3 shadow-[0_18px_44px_rgba(15,23,42,0.32)] outline-none"
        :style="{ width: `${PANEL_WIDTH}px`, ...panelStyle }"
        tabindex="-1"
        @keydown.esc="closePanel"
      >
        <!-- 年月切换 -->
        <div class="mb-2 flex items-center justify-between">
          <button
            type="button"
            class="ui-icon-btn flex h-7 w-7 items-center justify-center rounded-lg"
            title="上个月"
            @click="shiftMonth(-1)"
          >
            <ChevronLeft class="h-4 w-4" />
          </button>
          <span class="ui-text text-xs font-semibold">{{ viewTitle }}</span>
          <button
            type="button"
            class="ui-icon-btn flex h-7 w-7 items-center justify-center rounded-lg"
            title="下个月"
            @click="shiftMonth(1)"
          >
            <ChevronRight class="h-4 w-4" />
          </button>
        </div>

        <!-- 星期表头 -->
        <div class="grid grid-cols-7 text-center text-[10px]">
          <span
            v-for="h in WEEK_HEADERS"
            :key="h"
            class="py-1"
            :class="h === '六' || h === '日' ? 'text-rose-500 dark:text-rose-400' : 'ui-text-muted'"
          >
            {{ h }}
          </span>
        </div>

        <!-- 日期网格 -->
        <div class="grid grid-cols-7 gap-y-0.5">
          <button
            v-for="cell in cells"
            :key="cell.key"
            type="button"
            class="mx-auto flex h-7 w-7 items-center justify-center rounded-lg text-xs transition"
            :class="
              cell.iso === modelValue
                ? 'bg-[var(--accent-color)] font-semibold text-white shadow-sm'
                : cell.isToday
                  ? 'font-semibold text-[var(--accent-color)] ring-1 ring-[var(--accent-ring)] ring-inset hover:bg-[var(--ui-surface-hover)]'
                  : !cell.inMonth
                    ? 'ui-text-muted opacity-45 hover:bg-[var(--ui-surface)]'
                    : cell.isWeekend
                      ? 'text-rose-500 hover:bg-[var(--ui-surface-hover)] dark:text-rose-400'
                      : 'ui-text hover:bg-[var(--ui-surface-hover)]'
            "
            @click="selectDate(cell.iso)"
          >
            {{ cell.day }}
          </button>
        </div>

        <!-- 底部操作 -->
        <div class="ui-border mt-2 flex items-center justify-between border-t pt-2">
          <button
            type="button"
            class="ui-text-secondary rounded-lg px-2 py-1 text-xs transition hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)]"
            @click="goToday"
          >
            今天
          </button>
          <button
            v-if="modelValue"
            type="button"
            class="ui-text-muted rounded-lg px-2 py-1 text-xs transition hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)]"
            @click="clearDate"
          >
            清除
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.date-pop-enter-active,
.date-pop-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}

.date-pop-enter-from,
.date-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
