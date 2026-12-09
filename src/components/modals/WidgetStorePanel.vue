<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-vue-next'
import { GRID_SIZE_META } from '@shared/grid'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import {
  listWidgets,
  resolveWidgetConfig,
  WIDGET_CATEGORY_LABELS,
  type AnyWidgetDefinition,
  type WidgetCategory,
} from '@/widgets'

const props = defineProps<{
  targetGroupId: string
}>()

const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeCategory = ref<WidgetCategory | 'all'>('all')
const query = ref('')
const previewSizeIndex = reactive<Record<string, number>>({})
const cachedConfigs = new Map<string, Record<string, unknown>>()

const categoryOptions = computed<Array<{ id: WidgetCategory | 'all'; label: string }>>(() => [
  { id: 'all', label: '全部' },
  { id: 'efficiency', label: WIDGET_CATEGORY_LABELS.efficiency },
  { id: 'life', label: WIDGET_CATEGORY_LABELS.life },
  { id: 'tools', label: WIDGET_CATEGORY_LABELS.tools },
  { id: 'system', label: WIDGET_CATEGORY_LABELS.system },
])

const filteredWidgets = computed(() => {
  const q = query.value.trim().toLowerCase()
  return listWidgets({ storeOnly: true, category: activeCategory.value }).filter((def) => {
    if (!q) return true
    return (
      def.name.toLowerCase().includes(q) ||
      def.description.toLowerCase().includes(q) ||
      def.id.toLowerCase().includes(q)
    )
  })
})

function getPreviewSizes(def: AnyWidgetDefinition): readonly GridSize[] {
  return def.previewSizes && def.previewSizes.length > 0 ? def.previewSizes : def.supportedSizes
}

function getActiveSize(def: AnyWidgetDefinition): GridSize {
  const sizes = getPreviewSizes(def)
  const idx = previewSizeIndex[def.id] ?? 0
  return sizes[idx % sizes.length] ?? def.defaultSize
}

function stepSize(def: AnyWidgetDefinition, delta: number) {
  const sizes = getPreviewSizes(def)
  if (sizes.length <= 1) return
  const cur = previewSizeIndex[def.id] ?? 0
  previewSizeIndex[def.id] = (cur + delta + sizes.length) % sizes.length
}

function selectSizeIndex(def: AnyWidgetDefinition, idx: number) {
  previewSizeIndex[def.id] = idx
}

function getPreviewConfig(def: AnyWidgetDefinition): Record<string, unknown> {
  if (!cachedConfigs.has(def.id)) {
    cachedConfigs.set(def.id, resolveWidgetConfig(def, def.createDefaultConfig()))
  }
  return cachedConfigs.get(def.id)!
}

function getMockItem(def: AnyWidgetDefinition, size: GridSize): WidgetItem {
  return {
    id: `preview-${def.id}`,
    type: 'widget',
    widgetId: def.id,
    title: def.name,
    size,
    config: getPreviewConfig(def),
  }
}

function getPreviewBoxStyle(size: GridSize): Record<string, string> {
  switch (size) {
    case '1x1':
      return { width: '74px', height: '74px', borderRadius: '18px' }
    case '2x1':
      return { width: '176px', height: '74px', borderRadius: '18px' }
    case '1x2':
      return { width: '74px', height: '154px', borderRadius: '18px' }
    case '4x2':
      return { width: '100%', maxWidth: '300px', height: '142px', borderRadius: '20px' }
    case '2x2':
    default:
      return { width: '156px', height: '156px', borderRadius: '20px' }
  }
}

function addWidgetToDesktop(def: AnyWidgetDefinition) {
  const size = getActiveSize(def)
  const created = workspace.addWidget(props.targetGroupId, def.id, { size })
  if (created) {
    ui.notify(`已添加「${def.name}」(${GRID_SIZE_META[size].shortLabel})`, 'success', 1800)
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 搜索与分类筛选 -->
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-[180px] flex-1">
        <Search class="ui-text-muted pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
        <input
          v-model="query"
          type="text"
          placeholder="搜索小组件..."
          class="ui-input w-full rounded-xl py-2 pr-3 pl-8 text-xs"
        />
      </div>
      <div class="flex flex-wrap gap-1">
        <button
          v-for="cat in categoryOptions"
          :key="cat.id"
          type="button"
          class="rounded-lg px-2.5 py-1.5 text-xs transition"
          :class="activeCategory === cat.id ? 'ui-btn-accent font-medium' : 'ui-btn-secondary'"
          @click="activeCategory = cat.id"
        >
          {{ cat.label }}
        </button>
      </div>
    </div>

    <!-- 双列组件预览卡片（参照 go.itab.link） -->
    <div class="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
      <div
        v-for="def in filteredWidgets"
        :key="def.id"
        class="ui-surface flex flex-col justify-between gap-3 rounded-2xl p-4 transition hover:border-[var(--accent-ring)]"
      >
        <!-- 标题与简介 -->
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <h3 class="ui-text truncate text-sm font-semibold">{{ def.name }}</h3>
              <span class="ui-surface ui-text-muted rounded-md px-1.5 py-0.5 text-[10px]">
                {{ WIDGET_CATEGORY_LABELS[def.category] }}
              </span>
              <span
                v-if="def.kind === 'action'"
                class="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-400"
              >
                动作组件
              </span>
            </div>
            <p class="ui-text-muted mt-1 line-clamp-2 text-[11px] leading-relaxed">
              {{ def.description }}
            </p>
          </div>
          <span class="ui-surface ui-text-secondary shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-medium">
            {{ GRID_SIZE_META[getActiveSize(def)].shortLabel }}
          </span>
        </div>

        <!-- 实时组件尺寸轮播预览舞台 -->
        <div class="relative flex h-[176px] items-center justify-center rounded-2xl bg-slate-950/28 px-8 py-2 dark:bg-black/30">
          <button
            v-if="getPreviewSizes(def).length > 1"
            type="button"
            class="absolute left-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white/80 backdrop-blur-sm transition hover:bg-black/55 hover:text-white"
            title="上一个尺寸"
            @click="stepSize(def, -1)"
          >
            <ChevronLeft class="h-4 w-4" />
          </button>

          <div
            class="pointer-events-none overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.3)] transition-all duration-200"
            :style="getPreviewBoxStyle(getActiveSize(def))"
          >
            <component
              :is="def.cardComponent"
              :item="getMockItem(def, getActiveSize(def))"
              :size="getActiveSize(def)"
              :config="getPreviewConfig(def)"
              :can-edit="false"
              preview
            />
          </div>

          <button
            v-if="getPreviewSizes(def).length > 1"
            type="button"
            class="absolute right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white/80 backdrop-blur-sm transition hover:bg-black/55 hover:text-white"
            title="下一个尺寸"
            @click="stepSize(def, 1)"
          >
            <ChevronRight class="h-4 w-4" />
          </button>
        </div>

        <!-- 底部尺寸圆点与添加按钮 -->
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button
              v-for="(sz, sIdx) in getPreviewSizes(def)"
              :key="sz"
              type="button"
              :title="GRID_SIZE_META[sz].label"
              class="h-2 rounded-full transition-all"
              :class="
                getActiveSize(def) === sz
                  ? 'w-5 bg-[var(--accent-color)]'
                  : 'w-2 bg-slate-400/40 hover:bg-slate-400/75'
              "
              @click="selectSizeIndex(def, sIdx)"
            />
          </div>

          <button
            type="button"
            class="ui-btn-accent flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-medium"
            @click="addWidgetToDesktop(def)"
          >
            <Plus class="h-3.5 w-3.5" />
            添加
          </button>
        </div>
      </div>
    </div>

    <div v-if="filteredWidgets.length === 0" class="ui-text-muted py-10 text-center text-xs">
      没有找到匹配的小组件
    </div>
  </div>
</template>
