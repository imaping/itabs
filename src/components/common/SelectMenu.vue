<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'

interface SelectOption {
  value: T
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue: T
    options: SelectOption[]
    placeholder?: string
    menuMinWidth?: number
    disabled?: boolean
    size?: 'sm' | 'md'
  }>(),
  {
    placeholder: '请选择',
    menuMinWidth: 0,
    disabled: false,
    size: 'sm',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: T]
}>()

defineOptions({ inheritAttrs: false })

const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLDivElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)
const menuStyle = ref<CSSProperties>({})

const selectedOption = computed(() => props.options.find((opt) => opt.value === props.modelValue))
const triggerLabel = computed(() => selectedOption.value?.label ?? props.placeholder)

function updatePosition() {
  const el = triggerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const gap = 6
  const edge = 8
  const spaceBelow = window.innerHeight - rect.bottom - gap - edge
  const spaceAbove = rect.top - gap - edge
  const openUp = spaceBelow < 180 && spaceAbove > spaceBelow
  const style: CSSProperties = {
    minWidth: `${Math.max(rect.width, props.menuMinWidth)}px`,
    maxWidth: '320px',
    maxHeight: `${Math.max(120, Math.min(288, openUp ? spaceAbove : spaceBelow))}px`,
    left: `${Math.max(edge, Math.min(rect.left, window.innerWidth - 320 - edge))}px`,
  }
  if (openUp) style.bottom = `${window.innerHeight - rect.top + gap}px`
  else style.top = `${rect.bottom + gap}px`
  menuStyle.value = style
}

function scrollActiveIntoView() {
  void nextTick(() => {
    const container = menuRef.value
    if (!container) return
    const item = container.querySelectorAll<HTMLElement>('[data-option]')[activeIndex.value]
    item?.scrollIntoView({ block: 'nearest' })
  })
}

function openMenu() {
  if (props.disabled || open.value) return
  updatePosition()
  activeIndex.value = Math.max(
    0,
    props.options.findIndex((opt) => opt.value === props.modelValue),
  )
  open.value = true
  void nextTick(() => {
    menuRef.value?.focus({ preventScroll: true })
    scrollActiveIntoView()
  })
}

function closeMenu(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) triggerRef.value?.focus({ preventScroll: true })
}

function toggleMenu() {
  if (open.value) closeMenu()
  else openMenu()
}

function choose(option?: SelectOption) {
  if (!option) return
  emit('update:modelValue', option.value)
  closeMenu(true)
}

function moveActive(step: number) {
  if (props.options.length === 0) return
  activeIndex.value = (activeIndex.value + step + props.options.length) % props.options.length
  scrollActiveIntoView()
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    openMenu()
  }
}

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeMenu(true)
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveActive(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(-1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    activeIndex.value = 0
    scrollActiveIntoView()
  } else if (event.key === 'End') {
    event.preventDefault()
    activeIndex.value = props.options.length - 1
    scrollActiveIntoView()
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    choose(props.options[activeIndex.value])
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (triggerRef.value?.contains(target)) return
  if (menuRef.value?.contains(target)) return
  closeMenu()
}

function onViewportChange() {
  if (open.value) updatePosition()
}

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

watch(
  () => props.options,
  () => {
    if (open.value) updatePosition()
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
})
</script>

<template>
  <button
    ref="triggerRef"
    v-bind="$attrs"
    type="button"
    class="ui-input flex items-center justify-between gap-1.5 rounded-xl font-medium transition"
    :class="[
      size === 'md' ? 'px-3 py-2 text-xs' : 'px-2.5 py-1 text-xs',
      open ? 'border-[var(--accent-color)] shadow-[0_0_0_2px_var(--accent-soft)]' : '',
      disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
    ]"
    :disabled="disabled"
    aria-haspopup="listbox"
    :aria-expanded="open"
    @click.stop="toggleMenu"
    @keydown="onTriggerKeydown"
  >
    <span class="truncate">{{ triggerLabel }}</span>
    <ChevronDown
      class="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150"
      :class="open ? 'rotate-180' : ''"
    />
  </button>

  <Teleport to="body">
    <Transition name="select-pop">
      <div
        v-if="open"
        ref="menuRef"
        class="glass-panel fixed z-[130] overflow-y-auto overscroll-contain rounded-xl p-1 text-xs shadow-[0_18px_44px_rgba(15,23,42,0.3)] outline-none"
        :style="menuStyle"
        role="listbox"
        tabindex="-1"
        @keydown="onMenuKeydown"
        @click.stop
      >
        <button
          v-for="(opt, idx) in options"
          :key="String(opt.value)"
          data-option
          type="button"
          role="option"
          class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left whitespace-nowrap transition"
          :class="[
            opt.value === modelValue
              ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-color)]'
              : 'ui-text-secondary hover:bg-[var(--ui-surface-hover)] hover:text-[var(--ui-text)]',
            idx === activeIndex ? 'ring-1 ring-[var(--accent-ring)] ring-inset' : '',
          ]"
          :aria-selected="opt.value === modelValue"
          @click="choose(opt)"
          @mouseenter="activeIndex = idx"
        >
          <span class="truncate">{{ opt.label }}</span>
          <Check v-if="opt.value === modelValue" class="h-3.5 w-3.5 shrink-0" />
        </button>
        <div v-if="options.length === 0" class="ui-text-muted px-2.5 py-2">暂无可选项</div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.select-pop-enter-active,
.select-pop-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}

.select-pop-enter-from,
.select-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
