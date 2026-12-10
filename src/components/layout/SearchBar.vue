<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Calculator, ChevronDown, Clock, Search, SlidersHorizontal, X } from 'lucide-vue-next'
import SearchEngineIcon from './SearchEngineIcon.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'
import { evaluateQuickMath } from '@/utils/calc'

const HISTORY_KEY = 'itabs_search_history_v1'

const workspace = useWorkspaceStore()
const ui = useUiStore()

const query = ref('')
const focused = ref(false)
const showEngineMenu = ref(false)
const suggestions = ref<string[]>([])
const activeIndex = ref(-1)
const containerRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const history = ref<string[]>(loadHistory())

let suggestTimer: number | null = null

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

function saveHistory(keyword: string) {
  if (!workspace.settings.search.showHistory) return
  const clean = keyword.trim()
  if (!clean) return
  history.value = [clean, ...history.value.filter((h) => h !== clean)].slice(0, 8)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
}

function clearHistory() {
  history.value = []
  localStorage.removeItem(HISTORY_KEY)
}

const searchCfg = computed(() => workspace.settings.search)
const currentEngine = computed(() => workspace.currentEngine)
const mathResult = computed(() => evaluateQuickMath(query.value))
const hovered = ref(false)

const searchBgOpacity = computed(() => {
  const base = Math.min(0.88, Math.max(0.2, searchCfg.value.opacity))
  if (focused.value || hovered.value || showEngineMenu.value) {
    return Math.min(0.9, Math.max(0.7, base + 0.18))
  }
  return base
})

const dropdownItems = computed(() => {
  if (!query.value.trim()) {
    return searchCfg.value.showHistory ? history.value : []
  }
  return suggestions.value
})

const showDropdown = computed(() => {
  return focused.value && !showEngineMenu.value && (Boolean(mathResult.value) || dropdownItems.value.length > 0)
})

watch(query, (val) => {
  activeIndex.value = -1
  if (suggestTimer !== null) window.clearTimeout(suggestTimer)
  const clean = val.trim()
  if (!clean || !searchCfg.value.showSuggest || currentEngine.value.suggestKey === 'none') {
    suggestions.value = []
    return
  }
  suggestTimer = window.setTimeout(async () => {
    try {
      const res = await api.getSearchSuggestions(currentEngine.value.suggestKey, clean)
      if (query.value.trim() === clean) {
        suggestions.value = res.suggestions
      }
    } catch {
      suggestions.value = []
    }
  }, 180)
})

function executeSearch(text?: string) {
  const keyword = (text ?? query.value).trim()
  if (!keyword) return
  saveHistory(keyword)
  const url = currentEngine.value.urlTemplate.includes('%s')
    ? currentEngine.value.urlTemplate.replace('%s', encodeURIComponent(keyword))
    : `${currentEngine.value.urlTemplate}${encodeURIComponent(keyword)}`

  if (searchCfg.value.openInNewTab) {
    window.open(url, '_blank', 'noopener,noreferrer')
  } else {
    window.location.href = url
  }
  focused.value = false
}

async function copyMathResult() {
  if (!mathResult.value) return
  try {
    await navigator.clipboard.writeText(mathResult.value)
    ui.notify(`已复制计算结果：${mathResult.value}`, 'success')
  } catch {
    ui.notify(`计算结果：${mathResult.value}`, 'info')
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Tab') {
    e.preventDefault()
    workspace.cycleSearchEngine()
    ui.notify(`已切换搜索引擎：${workspace.currentEngine.name}`, 'info', 1200)
    return
  }

  if (e.key === 'ArrowDown') {
    if (!dropdownItems.value.length) return
    e.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % dropdownItems.value.length
    return
  }

  if (e.key === 'ArrowUp') {
    if (!dropdownItems.value.length) return
    e.preventDefault()
    activeIndex.value =
      activeIndex.value <= 0 ? dropdownItems.value.length - 1 : activeIndex.value - 1
    return
  }

  if (e.key === 'Enter') {
    if (e.altKey && mathResult.value) {
      e.preventDefault()
      void copyMathResult()
      return
    }
    if (activeIndex.value >= 0 && dropdownItems.value[activeIndex.value]) {
      e.preventDefault()
      query.value = dropdownItems.value[activeIndex.value]
      executeSearch(query.value)
      return
    }
    executeSearch()
    return
  }

  if (e.key === 'Escape') {
    focused.value = false
    showEngineMenu.value = false
    inputRef.value?.blur()
  }
}

function onOutsideClick(e: MouseEvent) {
  if (containerRef.value && !containerRef.value.contains(e.target as Node)) {
    focused.value = false
    showEngineMenu.value = false
  }
}

onMounted(() => {
  window.addEventListener('mousedown', onOutsideClick)
})

onUnmounted(() => {
  window.removeEventListener('mousedown', onOutsideClick)
  if (suggestTimer !== null) window.clearTimeout(suggestTimer)
})
</script>

<template>
  <div v-if="searchCfg.show" ref="containerRef" class="relative z-20 mx-auto w-full max-w-[600px]">
    <!-- 搜索框主体：复刻 go.itab.link 无白边极淡描边、左右 50px 对称图标按钮 -->
    <div
      class="flex items-center overflow-hidden border-[1.2px] shadow-[0_4px_18px_rgba(0,0,0,0.12)] backdrop-blur-md transition-colors duration-200"
      :style="{
        height: `${searchCfg.height}px`,
        borderRadius: `${searchCfg.radius}px`,
        backgroundColor: `rgba(var(--ui-search-bg), ${searchBgOpacity})`,
        borderColor: 'var(--ui-search-border)',
        color: 'var(--ui-search-text)',
      }"
      @mouseenter="hovered = true"
      @mouseleave="hovered = false"
    >
      <!-- 左侧搜索引擎切换器（固定 50px 宽，居中 20px 真实品牌图标 + 微弱小箭头） -->
      <button
        type="button"
        class="relative flex h-full w-[50px] shrink-0 cursor-pointer items-center justify-center transition hover:bg-black/6 dark:hover:bg-white/10"
        :title="`当前搜索引擎：${currentEngine.name}（点击切换，或在输入框按 Tab 快速轮换）`"
        aria-label="切换搜索引擎"
        @click="showEngineMenu = !showEngineMenu"
      >
        <SearchEngineIcon :engine="currentEngine" :size="20" />
        <ChevronDown class="absolute top-1/2 right-1 h-3 w-3 -translate-y-1/2 opacity-35" />
      </button>

      <!-- 输入框 -->
      <input
        ref="inputRef"
        v-model="query"
        type="text"
        class="h-full flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-[color:var(--ui-search-placeholder)]"
        placeholder="输入搜索内容"
        @focus="focused = true; showEngineMenu = false"
        @keydown="onKeyDown"
      />

      <!-- 清除按钮 -->
      <button
        v-if="query"
        type="button"
        aria-label="清空搜索词"
        class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-55 transition hover:bg-black/8 hover:opacity-100 dark:hover:bg-white/10"
        @click="query = ''; inputRef?.focus()"
      >
        <X class="h-3.5 w-3.5" />
      </button>

      <!-- 右侧搜索按钮（固定 50px 宽，与左侧严格对称） -->
      <button
        type="button"
        aria-label="执行搜索"
        class="flex h-full w-[50px] shrink-0 cursor-pointer items-center justify-center opacity-70 transition hover:bg-black/6 hover:opacity-100 dark:hover:bg-white/10"
        title="搜索"
        @click="executeSearch()"
      >
        <Search class="h-[18px] w-[18px]" />
      </button>
    </div>

    <!-- 搜索引擎下拉列表（使用真实品牌图标，紧凑卡片） -->
    <div
      v-if="showEngineMenu"
      class="glass-panel absolute top-[calc(100%+8px)] left-0 w-72 rounded-2xl p-2 shadow-2xl"
    >
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="engine in workspace.enabledEngines"
          :key="engine.id"
          type="button"
          class="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition"
          :class="engine.id === currentEngine.id ? 'ui-accent-soft ui-text border font-medium' : 'ui-btn-secondary border border-transparent bg-transparent'"
          @click="workspace.selectSearchEngine(engine.id); showEngineMenu = false; inputRef?.focus()"
        >
          <SearchEngineIcon :engine="engine" :size="18" />
          <span class="truncate">{{ engine.name }}</span>
        </button>
      </div>
      <div class="ui-border mt-2 border-t pt-2">
        <button
          type="button"
          class="ui-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl bg-transparent py-1.5 text-xs"
          @click="showEngineMenu = false; ui.openSettings('search')"
        >
          <SlidersHorizontal class="h-3.5 w-3.5" />
          管理或自定义搜索引擎
        </button>
      </div>
    </div>

    <!-- 搜索联想 / 历史 / 实时计算结果 -->
    <div
      v-if="showDropdown"
      class="glass-panel absolute top-[calc(100%+10px)] right-0 left-0 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
    >
      <button
        v-if="mathResult"
        type="button"
        class="ui-accent-soft mb-1 flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition"
        @click="copyMathResult"
      >
        <span class="ui-text flex items-center gap-2 font-medium">
          <Calculator class="h-4 w-4" style="color: var(--accent-color)" />
          {{ query.trim() }} = <strong>{{ mathResult }}</strong>
        </span>
        <span class="ui-text-muted text-xs">点击或 Alt+Enter 复制</span>
      </button>

      <div
        v-if="!query.trim() && dropdownItems.length > 0"
        class="ui-text-muted flex items-center justify-between px-3 py-1 text-[11px]"
      >
        <span>最近搜索</span>
        <button type="button" class="hover:underline" @click="clearHistory">清空</button>
      </div>

      <button
        v-for="(item, idx) in dropdownItems"
        :key="item"
        type="button"
        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition"
        :class="idx === activeIndex ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
        @mousedown.prevent="query = item; executeSearch(item)"
      >
        <Clock v-if="!query.trim()" class="h-3.5 w-3.5 shrink-0 opacity-60" />
        <Search v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
        <span class="truncate">{{ item }}</span>
      </button>
    </div>
  </div>
</template>
