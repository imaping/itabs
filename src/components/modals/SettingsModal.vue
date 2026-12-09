<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import {
  BookmarkPlus,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next'
import { ACCENT_COLORS, CLOCK_FONTS } from '@shared/presets'
import type { BackupSummary } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const backups = ref<BackupSummary[]>([])
const loadingBackups = ref(false)

const newEngine = reactive({
  name: '',
  urlTemplate: '',
  shortLabel: '',
})

const tabs = [
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'icon', label: '图标', icon: LayoutGrid },
  { id: 'clock', label: '时钟', icon: Clock },
  { id: 'search', label: '搜索', icon: Search },
  { id: 'sync', label: '同步', icon: Cloud },
]

async function fetchBackups() {
  if (!auth.canEdit) return
  loadingBackups.value = true
  try {
    const res = await api.getBackups()
    backups.value = res.backups
  } catch {
    backups.value = []
  } finally {
    loadingBackups.value = false
  }
}

watch(
  () => [ui.showSettingsModal, ui.settingsTab],
  ([open, tab]) => {
    if (open && tab === 'sync' && auth.canEdit) {
      void fetchBackups()
    }
  },
)

function addCustomEngine() {
  const name = newEngine.name.trim()
  const tpl = newEngine.urlTemplate.trim()
  if (!name || !tpl) {
    ui.notify('请填写引擎名称与带 %s 的搜索链接', 'error')
    return
  }
  workspace.addCustomSearchEngine({
    name,
    urlTemplate: tpl,
    suggestKey: 'none',
    shortLabel: newEngine.shortLabel.trim() || name.slice(0, 2),
    color: workspace.settings.accentColor || '#6366f1',
    enabled: true,
  })
  newEngine.name = ''
  newEngine.urlTemplate = ''
  newEngine.shortLabel = ''
  ui.notify(`已添加搜索引擎「${name}」`, 'success')
}

async function createManualBackup() {
  try {
    await workspace.pushNow({ backupLabel: '手动备份', silent: false })
    await fetchBackups()
  } catch {
    // 提示已在 store 内处理
  }
}

async function restoreBackup(id: string) {
  if (!window.confirm('确认恢复到该历史快照？当前数据会自动保存一份保护快照。')) return
  try {
    const res = await api.restoreBackup(id)
    workspace.applyRestoredWorkspace(res)
    await fetchBackups()
    ui.notify('已成功恢复历史快照', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '恢复失败', 'error')
  }
}

async function deleteBackup(id: string) {
  try {
    await api.deleteBackup(id)
    backups.value = backups.value.filter((b) => b.id !== id)
    ui.notify('已删除快照', 'info')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '删除失败', 'error')
  }
}

function exportJson() {
  const blob = new Blob([JSON.stringify(workspace.payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `mytab-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

async function importJson(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    workspace.replacePayloadFromImport(JSON.parse(text))
  } catch {
    ui.notify('无法解析 JSON 备份文件', 'error')
  } finally {
    ;(e.target as HTMLInputElement).value = ''
  }
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <Transition name="drawer-right">
    <div
      v-if="ui.showSettingsModal"
      class="fixed inset-0 z-50 flex justify-end bg-black/15"
      @click.self="ui.showSettingsModal = false"
    >
      <aside
        class="drawer-sheet glass-panel flex h-full w-full max-w-[460px] flex-col border-y-0 border-r-0 shadow-[-16px_0_48px_rgba(0,0,0,0.28)]"
      >
        <!-- 顶部栏 -->
        <div class="ui-border flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 class="ui-text text-base font-semibold">个人设置</h2>
            <p class="ui-text-muted text-[11px]">调整参数时左侧桌面实时生效</p>
          </div>
          <button
            type="button"
            aria-label="关闭设置抽屉"
            class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
            @click="ui.showSettingsModal = false"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <!-- 抽屉主体：左侧紧凑导航 + 右侧设置区 -->
        <div class="flex min-h-0 flex-1">
          <nav class="ui-border flex w-[76px] shrink-0 flex-col gap-1 border-r p-2">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              type="button"
              class="flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-medium transition"
              :class="ui.settingsTab === tab.id ? 'ui-btn-accent shadow-sm' : 'ui-btn-secondary bg-transparent'"
              @click="ui.settingsTab = tab.id"
            >
              <component :is="tab.icon" class="h-4 w-4" />
              <span>{{ tab.label }}</span>
            </button>
          </nav>

          <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-xs">
            <!-- 外观与壁纸 -->
            <template v-if="ui.settingsTab === 'appearance'">
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="ui-text font-medium">主题模式</div>
                <div class="grid grid-cols-3 gap-2">
                  <button
                    v-for="mode in [
                      { id: 'light', label: '浅色' },
                      { id: 'dark', label: '深色' },
                      { id: 'system', label: '跟随系统' },
                    ] as const"
                    :key="mode.id"
                    type="button"
                    class="rounded-xl py-2 font-medium transition"
                    :class="workspace.settings.theme === mode.id ? 'ui-btn-accent' : 'ui-btn-secondary'"
                    @click="workspace.updateSettings((s) => { s.theme = mode.id }, true)"
                  >
                    {{ mode.label }}
                  </button>
                </div>
              </section>

              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="ui-text font-medium">主题强调色</div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <button
                    v-for="color in ACCENT_COLORS"
                    :key="color"
                    type="button"
                    class="h-7 w-7 rounded-full transition hover:scale-110"
                    :class="
                      workspace.settings.accentColor === color
                        ? 'ring-2 ring-current ring-offset-2 ring-offset-transparent'
                        : ''
                    "
                    :style="{ backgroundColor: color, color }"
                    @click="workspace.updateSettings((s) => { s.accentColor = color }, true)"
                  />
                  <label
                    class="ui-btn-secondary flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px]"
                    title="自定义强调色"
                  >
                    <span>自选</span>
                    <input
                      type="color"
                      class="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                      :value="workspace.settings.accentColor"
                      @input="workspace.updateSettings((s) => { s.accentColor = ($event.target as HTMLInputElement).value }, true)"
                    />
                  </label>
                </div>
              </section>

              <section class="ui-surface space-y-3.5 rounded-2xl p-4">
                <div class="flex items-center justify-between">
                  <span class="ui-text font-medium">壁纸与磨砂效果</span>
                  <button
                    type="button"
                    class="ui-btn-accent flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="ui.showSettingsModal = false; ui.showWallpaperModal = true"
                  >
                    <ImageIcon class="h-3.5 w-3.5" />
                    壁纸库
                  </button>
                </div>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>壁纸模糊度</span>
                    <span>{{ workspace.settings.wallpaper.blur }} px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    :value="workspace.settings.wallpaper.blur"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.wallpaper.blur = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>壁纸暗色遮罩</span>
                    <span>{{ workspace.settings.wallpaper.maskOpacity }} %</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    :value="workspace.settings.wallpaper.maskOpacity"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.wallpaper.maskOpacity = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>
              </section>

              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="flex items-center justify-between">
                  <span class="ui-text-secondary">桌面模式</span>
                  <button
                    type="button"
                    class="ui-btn-secondary rounded-xl px-3 py-1.5 font-medium"
                    @click="workspace.toggleLayoutMode()"
                  >
                    {{ workspace.settings.layoutMode === 'grid' ? '网址导航模式' : '极简模式' }}
                  </button>
                </div>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">底部显示每日一言</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.showFooterQuote"
                    @change="workspace.updateSettings((s) => { s.showFooterQuote = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>
              </section>
            </template>

            <!-- 图标与网格 -->
            <template v-else-if="ui.settingsTab === 'icon'">
              <section class="ui-surface space-y-4 rounded-2xl p-4">
                <div class="flex items-center justify-between">
                  <span class="ui-text font-medium">图标形状</span>
                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.icon.style === 'rounded' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.icon.style = 'rounded' }, true)"
                    >
                      圆角
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.icon.style === 'circle' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.icon.style = 'circle' }, true)"
                    >
                      圆形
                    </button>
                  </div>
                </div>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>图标大小</span>
                    <span>{{ workspace.settings.icon.size }} px</span>
                  </div>
                  <input
                    type="range"
                    min="52"
                    max="92"
                    :value="workspace.settings.icon.size"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.size = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>图标圆角</span>
                    <span>{{ workspace.settings.icon.radius }} px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="32"
                    :value="workspace.settings.icon.radius"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.radius = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>网格间距</span>
                    <span>{{ workspace.settings.icon.gap }} px</span>
                  </div>
                  <input
                    type="range"
                    min="12"
                    max="44"
                    :value="workspace.settings.icon.gap"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.gap = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>图标区最大宽度</span>
                    <span>{{ workspace.settings.icon.maxWidth }} px</span>
                  </div>
                  <input
                    type="range"
                    min="760"
                    max="1560"
                    step="20"
                    :value="workspace.settings.icon.maxWidth"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.maxWidth = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>
              </section>

              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">显示图标名称</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.icon.showLabel"
                    @change="workspace.updateSettings((s) => { s.icon.showLabel = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">默认在新标签页打开网址</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.icon.openInNewTab"
                    @change="workspace.updateSettings((s) => { s.icon.openInNewTab = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <div v-if="auth.canEdit" class="ui-border flex items-center justify-between gap-3 border-t pt-3">
                  <div>
                    <div class="ui-text flex items-center gap-1 font-medium">
                      <Sparkles class="h-3.5 w-3.5" style="color: var(--accent-color)" />
                      一键升级官网图标
                    </div>
                    <div class="ui-text-muted mt-0.5 text-[11px]">将纯色文字图标自动切换为站点 Favicon</div>
                  </div>
                  <button
                    type="button"
                    class="ui-btn-accent shrink-0 rounded-xl px-3 py-1.5 font-medium"
                    @click="workspace.upgradeTextIconsToFavicon()"
                  >
                    升级
                  </button>
                </div>
              </section>
            </template>

            <!-- 时钟与侧栏 -->
            <template v-else-if="ui.settingsTab === 'clock'">
              <section class="ui-surface space-y-3.5 rounded-2xl p-4">
                <div class="ui-text font-medium">时钟显示</div>
                <div class="grid grid-cols-2 gap-2.5">
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示时钟</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.show"
                      @change="workspace.updateSettings((s) => { s.clock.show = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>24 小时制</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.hour24"
                      @change="workspace.updateSettings((s) => { s.clock.hour24 = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示秒数</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showSeconds"
                      @change="workspace.updateSettings((s) => { s.clock.showSeconds = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示农历</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showLunar"
                      @change="workspace.updateSettings((s) => { s.clock.showLunar = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                </div>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>时钟字号</span>
                    <span>{{ workspace.settings.clock.fontSize }} px</span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="110"
                    :value="workspace.settings.clock.fontSize"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.clock.fontSize = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="font in CLOCK_FONTS"
                    :key="font.id"
                    type="button"
                    class="rounded-xl px-3 py-1.5 font-medium"
                    :class="workspace.settings.clock.fontFamily === font.id ? 'ui-btn-accent' : 'ui-btn-secondary'"
                    @click="workspace.updateSettings((s) => { s.clock.fontFamily = font.id }, true)"
                  >
                    {{ font.label }}
                  </button>
                </div>
              </section>

              <section class="ui-surface space-y-3.5 rounded-2xl p-4">
                <div class="ui-text font-medium">侧边分组栏</div>
                <div class="flex items-center justify-between">
                  <span class="ui-text-secondary">停靠位置</span>
                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.sidebar.position === 'left' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'left' }, true)"
                    >
                      左侧
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.sidebar.position === 'right' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'right' }, true)"
                    >
                      右侧
                    </button>
                  </div>
                </div>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">自动隐藏侧边栏</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.sidebar.autoHide"
                    @change="workspace.updateSettings((s) => { s.sidebar.autoHide = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">鼠标滚轮切换分组</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.sidebar.wheelSwitch"
                    @change="workspace.updateSettings((s) => { s.sidebar.wheelSwitch = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>
              </section>
            </template>

            <!-- 搜索引擎 -->
            <template v-else-if="ui.settingsTab === 'search'">
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">显示顶部搜索栏</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.search.show"
                    @change="workspace.updateSettings((s) => { s.search.show = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">启用实时搜索联想</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.search.showSuggest"
                    @change="workspace.updateSettings((s) => { s.search.showSuggest = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>
              </section>

              <section class="ui-surface space-y-2.5 rounded-2xl p-4">
                <div class="ui-text font-medium">已配置搜索引擎</div>
                <div class="grid grid-cols-2 gap-2">
                  <div
                    v-for="engine in workspace.searchEngines"
                    :key="engine.id"
                    class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2"
                  >
                    <label class="flex cursor-pointer items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        class="h-3.5 w-3.5"
                        :checked="engine.enabled"
                        @change="workspace.toggleSearchEngine(engine.id)"
                      />
                      <span class="truncate">{{ engine.name }}</span>
                    </label>
                    <button
                      v-if="auth.canEdit && engine.id.startsWith('engine-')"
                      type="button"
                      class="ui-text-muted hover:text-rose-500"
                      @click="workspace.deleteSearchEngine(engine.id)"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>

              <section v-if="auth.canEdit" class="ui-surface space-y-2.5 rounded-2xl p-4">
                <div class="ui-text font-medium">添加自定义搜索引擎</div>
                <div class="grid grid-cols-3 gap-2">
                  <input
                    v-model="newEngine.name"
                    type="text"
                    placeholder="名称"
                    class="ui-input rounded-xl px-2.5 py-1.5"
                  />
                  <input
                    v-model="newEngine.shortLabel"
                    type="text"
                    maxlength="4"
                    placeholder="简称"
                    class="ui-input rounded-xl px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    class="ui-btn-accent flex items-center justify-center gap-1 rounded-xl font-medium"
                    @click="addCustomEngine"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    添加
                  </button>
                </div>
                <input
                  v-model="newEngine.urlTemplate"
                  type="text"
                  placeholder="带 %s 的搜索链接，如 https://www.npmjs.com/search?q=%s"
                  class="ui-input w-full rounded-xl px-2.5 py-1.5"
                />
              </section>
            </template>

            <!-- 云同步与备份 -->
            <template v-else-if="ui.settingsTab === 'sync'">
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div>
                  <div class="ui-text font-medium">Cloudflare D1 云端同步</div>
                  <div class="ui-text-muted mt-0.5">
                    当前版本：v{{ workspace.revision }} · 状态：{{ workspace.syncStatus }}
                  </div>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="workspace.pullFromCloud(false)"
                  >
                    <CloudDownload class="h-3.5 w-3.5" />
                    拉取云端
                  </button>
                  <button
                    v-if="auth.canEdit"
                    type="button"
                    class="ui-btn-accent flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="createManualBackup"
                  >
                    <CloudUpload class="h-3.5 w-3.5" />
                    立即同步并备份
                  </button>
                  <button
                    v-if="auth.canEdit && workspace.syncStatus === 'conflict'"
                    type="button"
                    class="rounded-xl bg-amber-500 px-3 py-1.5 font-medium text-slate-950 hover:bg-amber-400"
                    @click="workspace.pushNow({ force: true, backupLabel: '冲突强制覆盖' })"
                  >
                    强制覆盖云端
                  </button>
                </div>
              </section>

              <section class="ui-surface flex flex-wrap gap-2 rounded-2xl p-4">
                <button
                  type="button"
                  class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                  @click="exportJson"
                >
                  <Download class="h-3.5 w-3.5" />
                  导出 JSON
                </button>

                <label
                  v-if="auth.canEdit"
                  class="ui-btn-secondary flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                >
                  <Upload class="h-3.5 w-3.5" />
                  导入 JSON
                  <input type="file" accept=".json" class="hidden" @change="importJson" />
                </label>

                <button
                  v-if="auth.canEdit"
                  type="button"
                  class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                  @click="ui.showSettingsModal = false; ui.showBookmarkImportModal = true"
                >
                  <BookmarkPlus class="h-3.5 w-3.5" />
                  导入书签 HTML
                </button>

                <button
                  v-if="auth.canEdit"
                  type="button"
                  class="flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 font-medium text-rose-500 hover:bg-rose-500/25 dark:text-rose-300"
                  @click="workspace.resetSettingsOnly()"
                >
                  <RotateCcw class="h-3.5 w-3.5" />
                  重置外观
                </button>
              </section>

              <section v-if="auth.canEdit" class="ui-surface space-y-2.5 rounded-2xl p-4">
                <div class="ui-text flex items-center gap-1.5 font-medium">
                  <History class="h-4 w-4" style="color: var(--accent-color)" />
                  云端历史快照（最近 30 条）
                </div>

                <div v-if="loadingBackups" class="ui-text-muted py-4 text-center">加载中...</div>
                <div v-else-if="backups.length === 0" class="ui-text-muted py-4 text-center">
                  暂无历史快照
                </div>
                <div v-else class="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  <div
                    v-for="bk in backups"
                    :key="bk.id"
                    class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2"
                  >
                    <div class="min-w-0 pr-2">
                      <div class="ui-text truncate font-medium">{{ bk.label }} (v{{ bk.revision }})</div>
                      <div class="ui-text-muted text-[11px]">{{ formatTime(bk.createdAt) }}</div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        class="ui-btn-accent rounded-lg px-2.5 py-1 text-[11px]"
                        @click="restoreBackup(bk.id)"
                      >
                        恢复
                      </button>
                      <button
                        type="button"
                        class="ui-icon-btn rounded-lg p-1 hover:text-rose-500"
                        @click="deleteBackup(bk.id)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </template>
          </div>
        </div>
      </aside>
    </div>
  </Transition>
</template>
