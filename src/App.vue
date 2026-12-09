<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Copy, LayoutGrid, Leaf, Loader2, Lock, RefreshCw } from 'lucide-vue-next'
import BlurAdjustBar from '@/components/common/BlurAdjustBar.vue'
import ContextMenu from '@/components/common/ContextMenu.vue'
import DragGhost from '@/components/common/DragGhost.vue'
import ToastContainer from '@/components/common/ToastContainer.vue'
import ClockHeader from '@/components/layout/ClockHeader.vue'
import SearchBar from '@/components/layout/SearchBar.vue'
import Sidebar from '@/components/layout/Sidebar.vue'
import WallpaperBg from '@/components/layout/WallpaperBg.vue'
import AddItemModal from '@/components/modals/AddItemModal.vue'
import AuthModal from '@/components/modals/AuthModal.vue'
import BookmarkImportModal from '@/components/modals/BookmarkImportModal.vue'
import GroupModal from '@/components/modals/GroupModal.vue'
import QuickSearchModal from '@/components/modals/QuickSearchModal.vue'
import SettingsModal from '@/components/modals/SettingsModal.vue'
import WallpaperModal from '@/components/modals/WallpaperModal.vue'
import FolderModal from '@/components/nav/FolderModal.vue'
import NavGrid from '@/components/nav/NavGrid.vue'
import WidgetModalHost from '@/widgets/WidgetModalHost.vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore, type ContextMenuItem } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { fetchRandomQuote, loadCachedQuote, type QuoteItem } from '@/utils/quote'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const currentQuote = ref<QuoteItem>(loadCachedQuote())
const loadingQuote = ref(false)
const showQuoteActions = ref(false)
let wheelCooldown = 0
let colorSchemeQuery: MediaQueryList | null = null

const isMinimal = computed(() => workspace.settings.layoutMode === 'minimal')

const formattedQuoteAuthor = computed(() => {
  const author = currentQuote.value.author.trim()
  if (!author) return ''
  return author.startsWith('-') ? author : `— ${author}`
})

const mainPaddingStyle = computed(() => {
  if (isMinimal.value || workspace.settings.sidebar.autoHide) return {}
  const w = workspace.settings.sidebar.width
  return workspace.settings.sidebar.position === 'right'
    ? { paddingRight: `${w}px` }
    : { paddingLeft: `${w}px` }
})

function applyThemeAndAccent() {
  const theme = workspace.settings.theme
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.style.setProperty('--accent-color', workspace.settings.accentColor)
}

watch(
  () => [workspace.settings.theme, workspace.settings.accentColor],
  () => applyThemeAndAccent(),
  { immediate: true },
)

async function refreshQuote(showError = false) {
  if (loadingQuote.value) return
  loadingQuote.value = true
  try {
    const next = await fetchRandomQuote()
    if (next) {
      currentQuote.value = next
    } else if (showError) {
      ui.notify('获取每日一言失败，请稍后重试', 'error')
    }
  } finally {
    loadingQuote.value = false
  }
}

async function copyQuote() {
  const suffix = formattedQuoteAuthor.value ? ` ${formattedQuoteAuthor.value}` : ''
  try {
    await navigator.clipboard.writeText(`${currentQuote.value.text}${suffix}`)
    ui.notify('已复制一言', 'success', 1400)
  } catch {
    // 忽略无剪贴板权限
  }
}

function onDesktopClick() {
  if (ui.isEditHomeMode) {
    ui.exitEditHomeMode()
  }
}

function getCurrentWallpaperDownloadUrl(): string {
  const wp = workspace.settings.wallpaper
  if (wp.mode === 'bing' || wp.mode === 'url' || wp.mode === 'r2') return wp.value || ''
  return ''
}

function onDesktopContextMenu(e: MouseEvent) {
  const downloadUrl = getCurrentWallpaperDownloadUrl()
  const items: ContextMenuItem[] = [
    {
      label: '全局快搜书签',
      icon: 'Search',
      shortcut: 'Ctrl+K',
      action: () => {
        ui.showQuickSearch = true
      },
    },
    {
      label: '更换壁纸',
      icon: 'Image',
      shortcut: downloadUrl ? undefined : 'Ctrl+G',
      action: () => {
        ui.showWallpaperModal = true
      },
      inlineActions: downloadUrl
        ? [
            {
              icon: 'Download',
              title: '下载当前壁纸',
              action: () => window.open(downloadUrl, '_blank', 'noopener,noreferrer'),
            },
          ]
        : undefined,
    },
    {
      label: '模糊度与遮罩调节',
      icon: 'Sliders',
      action: () => {
        ui.showWallpaperAdjustBar = true
      },
    },
    {
      label: isMinimal.value ? '切换到网址导航模式' : '切换到极简模式',
      icon: isMinimal.value ? 'LayoutGrid' : 'Leaf',
      action: () => workspace.toggleLayoutMode(),
    },
  ]

  if (auth.canEdit) {
    items.unshift(
      {
        label: '添加图标 / 小组件',
        icon: 'Plus',
        action: () => ui.openAddLinkModal('widgets'),
      },
      {
        label: ui.isEditHomeMode ? '退出编辑主页' : '编辑主页',
        icon: 'SlidersHorizontal',
        action: () => (ui.isEditHomeMode ? ui.exitEditHomeMode() : ui.enterEditHomeMode()),
      },
      { label: '—', divider: true },
    )
    items.push(
      { label: '—', divider: true },
      {
        label: '立即同步到云端',
        icon: 'CloudUpload',
        action: () => void workspace.pushNow({ backupLabel: '右键手动同步' }),
      },
    )
  } else {
    items.push(
      { label: '—', divider: true },
      {
        label: '解锁编辑权限',
        icon: 'Lock',
        action: () => {
          ui.showAuthModal = true
        },
      },
    )
  }

  items.push({
    label: '打开设置',
    icon: 'Settings',
    action: () => ui.openSettings('appearance'),
  })

  ui.openContextMenu(e, items)
}

function onGlobalKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (ui.closeTopModal()) {
      e.preventDefault()
    }
    return
  }

  const tag = (e.target as HTMLElement | null)?.tagName
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable

  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'f')) {
    e.preventDefault()
    ui.showQuickSearch = !ui.showQuickSearch
    return
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
    e.preventDefault()
    ui.showWallpaperModal = !ui.showWallpaperModal
    return
  }

  if (e.altKey && !isTyping && e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1
    if (workspace.groups[idx]) {
      e.preventDefault()
      const curIdx = workspace.groups.findIndex((g) => g.id === ui.activeGroupId)
      ui.setActiveGroup(workspace.groups[idx].id, idx >= curIdx ? 'down' : 'up')
    }
  }
}

function onDesktopWheel(e: WheelEvent) {
  if (!workspace.settings.sidebar.wheelSwitch || isMinimal.value) return
  if (
    ui.showAddModal ||
    ui.showSettingsModal ||
    ui.showWallpaperModal ||
    ui.showQuickSearch ||
    ui.openFolderRef ||
    ui.activeWidgetModal
  ) {
    return
  }
  const el = e.currentTarget as HTMLElement
  if (el.scrollHeight > el.clientHeight + 8) return

  const now = Date.now()
  if (now - wheelCooldown < 280) return
  wheelCooldown = now

  const groups = workspace.groups
  if (groups.length <= 1) return
  const idx = groups.findIndex((g) => g.id === ui.activeGroupId)
  const delta = e.deltaY > 0 ? 1 : -1
  const nextIdx = (idx + delta + groups.length) % groups.length
  ui.setActiveGroup(groups[nextIdx].id, delta > 0 ? 'down' : 'up')
}

onMounted(async () => {
  window.addEventListener('keydown', onGlobalKeyDown)
  colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
  colorSchemeQuery.addEventListener('change', applyThemeAndAccent)

  void refreshQuote(false)
  await auth.refreshStatus()
  if (!auth.needsLoginToView) {
    await workspace.pullFromCloud(true)
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeyDown)
  colorSchemeQuery?.removeEventListener('change', applyThemeAndAccent)
})
</script>

<template>
  <div class="relative h-screen w-screen overflow-hidden">
    <WallpaperBg />

    <!-- 私密模式未登录拦截屏（当 ACCESS_MODE=private 时生效） -->
    <div
      v-if="auth.needsLoginToView"
      class="flex h-full w-full flex-col items-center justify-center gap-6 px-4 text-center"
    >
      <ClockHeader />
      <div class="glass-panel w-full max-w-sm rounded-3xl p-6 shadow-2xl">
        <Lock class="mx-auto mb-3 h-7 w-7" style="color: var(--accent-color)" />
        <h1 class="ui-text text-base font-semibold">个人私密导航已锁定</h1>
        <p class="ui-text-muted mt-1.5 text-xs">输入管理密码解锁并同步你的全部书签导航</p>
        <button
          type="button"
          class="ui-btn-accent mt-4 w-full rounded-xl py-2.5 text-sm font-medium"
          @click="ui.showAuthModal = true"
        >
          输入密码解锁
        </button>
      </div>
    </div>

    <!-- 主桌面界面 -->
    <template v-else>
      <Sidebar v-if="!isMinimal" />

      <!-- 右上角极简/导航模式切换 -->
      <div class="fixed top-4 right-5 z-30 flex items-center gap-2">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-slate-900/35 text-white/80 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
          :title="isMinimal ? '切换到网址导航模式' : '切换到极简模式'"
          aria-label="切换极简或网址导航模式"
          @click="workspace.toggleLayoutMode()"
        >
          <LayoutGrid v-if="isMinimal" class="h-4.5 w-4.5" />
          <Leaf v-else class="h-4.5 w-4.5" />
        </button>
      </div>

      <!-- 中央可滚动工作区 -->
      <main
        class="flex h-full w-full flex-col overflow-y-auto px-5 transition-all duration-300 sm:px-10"
        :style="mainPaddingStyle"
        @click="onDesktopClick"
        @contextmenu="onDesktopContextMenu"
        @wheel="onDesktopWheel"
      >
        <div
          class="mx-auto flex w-full flex-1 flex-col items-center"
          :class="isMinimal ? 'justify-center gap-8 pb-16' : 'pt-10 sm:pt-12'"
        >
          <ClockHeader />

          <div class="mt-6 w-full" :class="isMinimal ? 'mt-0' : 'mb-9'">
            <SearchBar />
          </div>

          <NavGrid v-if="!isMinimal" class="flex-1" />
        </div>

        <!-- 底部每日一言（直连 base.itab.link/yiyan/random?lang=cn） -->
        <footer
          v-if="workspace.settings.showFooterQuote"
          class="mt-auto flex flex-col items-center pb-5 pt-2 text-center text-xs text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]"
        >
          <div
            class="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 transition hover:bg-black/25 hover:text-white"
            @click="showQuoteActions = !showQuoteActions"
          >
            <span>「{{ currentQuote.text }}」</span>
            <span v-if="showQuoteActions && formattedQuoteAuthor" class="text-white/65">
              {{ formattedQuoteAuthor }}
            </span>
            <template v-if="showQuoteActions">
              <button
                type="button"
                class="rounded-full p-1 hover:bg-white/15"
                title="复制"
                aria-label="复制每日一言"
                @click.stop="copyQuote"
              >
                <Copy class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="rounded-full p-1 hover:bg-white/15"
                title="换一句"
                aria-label="换一句每日一言"
                :disabled="loadingQuote"
                @click.stop="refreshQuote(true)"
              >
                <Loader2 v-if="loadingQuote" class="h-3.5 w-3.5 animate-spin" />
                <RefreshCw v-else class="h-3.5 w-3.5" />
              </button>
            </template>
          </div>
        </footer>
      </main>
    </template>

    <!-- 弹窗与抽屉浮层 -->
    <FolderModal />
    <WidgetModalHost />
    <AddItemModal />
    <QuickSearchModal />
    <GroupModal />
    <WallpaperModal />
    <SettingsModal />
    <AuthModal />
    <BookmarkImportModal />
    <BlurAdjustBar />
    <DragGhost />
    <ContextMenu />
    <ToastContainer />
  </div>
</template>
