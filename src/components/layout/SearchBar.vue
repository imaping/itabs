<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Calculator, ChevronDown, Clock, Search, SlidersHorizontal, X } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'
import { evaluateQuickMath } from '@/utils/calc'

const HISTORY_KEY = 'mytab_search_history_v1'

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
  <div v-if="searchCfg.show" ref="containerRef" class="relative z-20 mx-auto w-full max-w-[620px]">
    <!-- 搜索框主体 -->
    <div
      class="flex items-center border border-white/25 text-white shadow-[0_10px_32px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl transition-all duration-200"
      :class="focused ? 'border-white/45 ring-2 ring-white/30' : 'hover:border-white/38'"
      :style="{
        height: `${searchCfg.height}px`,
        borderRadius: `${searchCfg.radius}px`,
        backgroundColor: `rgba(15, 23, 42, ${Math.max(0.28, searchCfg.opacity - 0.08)})`,
      }"
    >
      <!-- 左侧搜索引擎切换器 -->
      <button
        type="button"
        class="ml-1.5 flex h-[calc(100%-10px)] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white/90 transition hover:bg-white/12"
        title="点击切换搜索引擎，或在输入框按 Tab 快速轮换"
        @click="showEngineMenu = !showEngineMenu"
      >
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm"
          :style="{ backgroundColor: currentEngine.color || '#4f46e5' }"
        >
          {{ currentEngine.shortLabel || currentEngine.name.slice(0, 1) }}
        </span>
        <span class="hidden sm:inline">{{ currentEngine.name }}</span>
        <ChevronDown class="h-3.5 w-3.5 text-white/65" />
      </button>

      <!-- 输入框 -->
      <input
        ref="inputRef"
        v-model="query"
        type="text"
        class="h-full flex-1 bg-transparent px-2 text-sm text-white placeholder-white/55 outline-none"
        :placeholder="`使用 ${currentEngine.name} 搜索...（Tab 切换引擎 / Ctrl+K 搜书签）`"
        @focus="focused = true; showEngineMenu = false"
        @keydown="onKeyDown"
      />

      <!-- 清除按钮 -->
      <button
        v-if="query"
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
        @click="query = ''; inputRef?.focus()"
      >
        <X class="h-4 w-4" />
      </button>

      <!-- 搜索按钮 -->
      <button
        type="button"
        class="mr-1.5 flex h-[calc(100%-10px)] w-10 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
        title="搜索"
        @click="executeSearch()"
      >
        <Search class="h-4.5 w-4.5" />
      </button>
    </div>

    <!-- 搜索引擎下拉列表 -->
    <div
      v-if="showEngineMenu"
      class="glass-panel absolute top-[calc(100%+10px)] left-0 w-72 rounded-2xl p-2 text-white shadow-2xl"
    >
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="engine in workspace.enabledEngines"
          :key="engine.id"
          type="button"
          class="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition"
          :class="
            engine.id === currentEngine.id
              ? 'bg-white/20 font-medium text-white'
              : 'text-white/80 hover:bg-white/10'
          "
          @click="workspace.selectSearchEngine(engine.id); showEngineMenu = false; inputRef?.focus()"
        >
          <span
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
            :style="{ backgroundColor: engine.color || '#4f46e5' }"
          >
            {{ engine.shortLabel || engine.name.slice(0, 1) }}
          </span>
          <span class="truncate">{{ engine.name }}</span>
        </button>
      </div>
      <div class="mt-2 border-t border-white/10 pt-2">
        <button
          type="button"
          class="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs text-white/75 transition hover:bg-white/10 hover:text-white"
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
      class="glass-panel absolute top-[calc(100%+10px)] right-0 left-0 overflow-hidden rounded-2xl p-1.5 text-white shadow-2xl"
    >
      <!-- 实时算式计算结果 -->
      <button
        v-if="mathResult"
        type="button"
        class="mb-1 flex w-full items-center justify-between rounded-xl bg-indigo-500/25 px-3 py-2 text-left text-sm transition hover:bg-indigo-500/35"
        @click="copyMathResult"
      >
        <span class="flex items-center gap-2 font-medium text-indigo-100">
          <Calculator class="h-4 w-4 text-indigo-300" />
          {{ query.trim() }} = <strong class="text-white">{{ mathResult }}</strong>
        </span>
        <span class="text-xs text-indigo-200/80">点击或 Alt+Enter 复制</span>
      </button>

      <!-- 历史头部 -->
      <div
        v-if="!query.trim() && dropdownItems.length > 0"
        class="flex items-center justify-between px-3 py-1 text-[11px] text-white/55"
      >
        <span>最近搜索</span>
        <button type="button" class="hover:text-white" @click="clearHistory">清空</button>
      </div>

      <button
        v-for="(item, idx) in dropdownItems"
        :key="item"
        type="button"
        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition"
        :class="idx === activeIndex ? 'bg-white/20 text-white' : 'text-white/85 hover:bg-white/10'"
        @mousedown.prevent="query = item; executeSearch(item)"
      >
        <Clock v-if="!query.trim()" class="h-3.5 w-3.5 shrink-0 text-white/45" />
        <Search v-else class="h-3.5 w-3.5 shrink-0 text-white/45" />
        <span class="truncate">{{ item }}</span>
      </button>
    </div>
  </div>
</template>
