<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import {
  BookmarkPlus,
  CloudDownload,
  CloudUpload,
  Download,
  History,
  Plus,
  RotateCcw,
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
  { id: 'appearance', label: '外观与布局' },
  { id: 'icon', label: '图标与网格' },
  { id: 'clock', label: '时钟与侧栏' },
  { id: 'search', label: '搜索引擎' },
  { id: 'sync', label: '云同步与备份' },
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
    color: '#6366f1',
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
  <Transition name="modal-fade">
    <div
      v-if="ui.showSettingsModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      @click.self="ui.showSettingsModal = false"
    >
      <div class="glass-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl text-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 class="text-base font-semibold">个人设置</h2>
          <button
            type="button"
            aria-label="关闭设置"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            @click="ui.showSettingsModal = false"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
          <!-- 左侧导航 -->
          <nav class="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-3 sm:w-44 sm:flex-col sm:border-r sm:border-b-0">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              type="button"
              class="shrink-0 rounded-xl px-3 py-2 text-left text-xs font-medium transition"
              :class="ui.settingsTab === tab.id ? 'bg-indigo-500 text-white' : 'text-white/75 hover:bg-white/10'"
              @click="ui.settingsTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </nav>

          <!-- 右侧面板 -->
          <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-6 text-xs">
            <!-- 外观与布局 -->
            <template v-if="ui.settingsTab === 'appearance'">
              <div class="space-y-3">
                <div class="font-medium text-white/90">主题模式</div>
                <div class="flex gap-2">
                  <button
                    v-for="mode in [
                      { id: 'dark', label: '深色' },
                      { id: 'light', label: '浅色' },
                      { id: 'system', label: '跟随系统' },
                    ] as const"
                    :key="mode.id"
                    type="button"
                    class="rounded-xl px-4 py-2 transition"
                    :class="workspace.settings.theme === mode.id ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75'"
                    @click="workspace.updateSettings((s) => { s.theme = mode.id }, true)"
                  >
                    {{ mode.label }}
                  </button>
                </div>
              </div>

              <div class="space-y-3">
                <div class="font-medium text-white/90">主题强调色</div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    v-for="color in ACCENT_COLORS"
                    :key="color"
                    type="button"
                    class="h-7 w-7 rounded-full transition hover:scale-110"
                    :class="workspace.settings.accentColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''"
                    :style="{ backgroundColor: color }"
                    @click="workspace.updateSettings((s) => { s.accentColor = color }, true)"
                  />
                </div>
              </div>

              <div class="space-y-3 border-t border-white/10 pt-4">
                <div class="flex items-center justify-between">
                  <span>桌面模式（极简模式仅显示时钟与搜索栏）</span>
                  <button
                    type="button"
                    class="rounded-xl bg-white/12 px-3 py-1.5 hover:bg-white/20"
                    @click="workspace.toggleLayoutMode()"
                  >
                    当前：{{ workspace.settings.layoutMode === 'grid' ? '网址导航模式' : '极简模式' }}
                  </button>
                </div>

                <label class="flex items-center justify-between">
                  <span>底部显示每日一言</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.showFooterQuote"
                    @change="workspace.updateSettings((s) => { s.showFooterQuote = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <div class="flex items-center justify-between pt-2">
                  <span>壁纸设置与模糊调节</span>
                  <button
                    type="button"
                    class="rounded-xl bg-indigo-500 px-3.5 py-1.5 font-medium text-white hover:bg-indigo-400"
                    @click="ui.showSettingsModal = false; ui.showWallpaperModal = true"
                  >
                    打开壁纸库
                  </button>
                </div>
              </div>
            </template>

            <!-- 图标与网格 -->
            <template v-else-if="ui.settingsTab === 'icon'">
              <div class="space-y-4">
                <div class="flex items-center justify-between">
                  <span>图标形状</span>
                  <div class="flex gap-2">
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5"
                      :class="workspace.settings.icon.style === 'rounded' ? 'bg-indigo-500' : 'bg-white/10'"
                      @click="workspace.updateSettings((s) => { s.icon.style = 'rounded' }, true)"
                    >
                      圆角矩形
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5"
                      :class="workspace.settings.icon.style === 'circle' ? 'bg-indigo-500' : 'bg-white/10'"
                      @click="workspace.updateSettings((s) => { s.icon.style = 'circle' }, true)"
                    >
                      圆形
                    </button>
                  </div>
                </div>

                <label class="block space-y-1.5">
                  <div class="flex justify-between">
                    <span>图标大小</span>
                    <span>{{ workspace.settings.icon.size }} px</span>
                  </div>
                  <input
                    type="range"
                    min="52"
                    max="92"
                    :value="workspace.settings.icon.size"
                    class="w-full accent-indigo-400"
                    @input="workspace.updateSettings((s) => { s.icon.size = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="flex justify-between">
                    <span>图标圆角</span>
                    <span>{{ workspace.settings.icon.radius }} px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="32"
                    :value="workspace.settings.icon.radius"
                    class="w-full accent-indigo-400"
                    @input="workspace.updateSettings((s) => { s.icon.radius = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="flex justify-between">
                    <span>网格间距</span>
                    <span>{{ workspace.settings.icon.gap }} px</span>
                  </div>
                  <input
                    type="range"
                    min="12"
                    max="44"
                    :value="workspace.settings.icon.gap"
                    class="w-full accent-indigo-400"
                    @input="workspace.updateSettings((s) => { s.icon.gap = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="flex justify-between">
                    <span>图标区最大宽度</span>
                    <span>{{ workspace.settings.icon.maxWidth }} px</span>
                  </div>
                  <input
                    type="range"
                    min="760"
                    max="1560"
                    step="20"
                    :value="workspace.settings.icon.maxWidth"
                    class="w-full accent-indigo-400"
                    @input="workspace.updateSettings((s) => { s.icon.maxWidth = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span>显示图标下方名称</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.icon.showLabel"
                    @change="workspace.updateSettings((s) => { s.icon.showLabel = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span>默认在新标签页打开网址</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.icon.openInNewTab"
                    @change="workspace.updateSettings((s) => { s.icon.openInNewTab = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <div v-if="auth.canEdit" class="flex items-center justify-between border-t border-white/10 pt-3">
                  <div>
                    <div class="font-medium text-white/90">一键升级为官网真实图标</div>
                    <div class="mt-0.5 text-white/55">将当前纯色文字块图标自动切换为站点 Favicon（加载失败仍自动兜底）</div>
                  </div>
                  <button
                    type="button"
                    class="shrink-0 rounded-xl bg-indigo-500/85 px-3 py-1.5 font-medium text-white hover:bg-indigo-400"
                    @click="workspace.upgradeTextIconsToFavicon()"
                  >
                    立即升级
                  </button>
                </div>
              </div>
            </template>

            <!-- 时钟与侧栏 -->
            <template v-else-if="ui.settingsTab === 'clock'">
              <div class="space-y-4">
                <div class="font-medium text-white/90">时钟显示</div>
                <div class="grid grid-cols-2 gap-3">
                  <label class="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                    <span>显示时钟</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-indigo-500"
                      :checked="workspace.settings.clock.show"
                      @change="workspace.updateSettings((s) => { s.clock.show = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                    <span>24 小时制</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-indigo-500"
                      :checked="workspace.settings.clock.hour24"
                      @change="workspace.updateSettings((s) => { s.clock.hour24 = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                    <span>显示秒数</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-indigo-500"
                      :checked="workspace.settings.clock.showSeconds"
                      @change="workspace.updateSettings((s) => { s.clock.showSeconds = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                  <label class="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
                    <span>显示农历</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-indigo-500"
                      :checked="workspace.settings.clock.showLunar"
                      @change="workspace.updateSettings((s) => { s.clock.showLunar = ($event.target as HTMLInputElement).checked }, true)"
                    />
                  </label>
                </div>

                <label class="block space-y-1.5">
                  <div class="flex justify-between">
                    <span>时钟字号</span>
                    <span>{{ workspace.settings.clock.fontSize }} px</span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="110"
                    :value="workspace.settings.clock.fontSize"
                    class="w-full accent-indigo-400"
                    @input="workspace.updateSettings((s) => { s.clock.fontSize = Number(($event.target as HTMLInputElement).value) }, true)"
                  />
                </label>

                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="font in CLOCK_FONTS"
                    :key="font.id"
                    type="button"
                    class="rounded-xl px-3 py-1.5"
                    :class="workspace.settings.clock.fontFamily === font.id ? 'bg-indigo-500' : 'bg-white/10'"
                    @click="workspace.updateSettings((s) => { s.clock.fontFamily = font.id }, true)"
                  >
                    {{ font.label }}
                  </button>
                </div>

                <div class="border-t border-white/10 pt-4 font-medium text-white/90">侧边栏</div>
                <div class="flex items-center justify-between">
                  <span>停靠位置</span>
                  <div class="flex gap-2">
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5"
                      :class="workspace.settings.sidebar.position === 'left' ? 'bg-indigo-500' : 'bg-white/10'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'left' }, true)"
                    >
                      左侧
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5"
                      :class="workspace.settings.sidebar.position === 'right' ? 'bg-indigo-500' : 'bg-white/10'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'right' }, true)"
                    >
                      右侧
                    </button>
                  </div>
                </div>

                <label class="flex items-center justify-between">
                  <span>自动隐藏侧边栏（鼠标移到边缘展开）</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.sidebar.autoHide"
                    @change="workspace.updateSettings((s) => { s.sidebar.autoHide = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span>鼠标滚轮在空白区切换分组</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.sidebar.wheelSwitch"
                    @change="workspace.updateSettings((s) => { s.sidebar.wheelSwitch = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>
              </div>
            </template>

            <!-- 搜索引擎 -->
            <template v-else-if="ui.settingsTab === 'search'">
              <div class="space-y-4">
                <label class="flex items-center justify-between">
                  <span>显示顶部搜索栏</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.search.show"
                    @change="workspace.updateSettings((s) => { s.search.show = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span>启用搜索实时联想（Worker 代理）</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4 accent-indigo-500"
                    :checked="workspace.settings.search.showSuggest"
                    @change="workspace.updateSettings((s) => { s.search.showSuggest = ($event.target as HTMLInputElement).checked }, true)"
                  />
                </label>

                <div class="border-t border-white/10 pt-3">
                  <div class="mb-2 font-medium text-white/90">已配置搜索引擎（点击勾选启用）</div>
                  <div class="grid grid-cols-2 gap-2">
                    <div
                      v-for="engine in workspace.searchEngines"
                      :key="engine.id"
                      class="flex items-center justify-between rounded-xl border border-white/10 bg-white/6 px-3 py-2"
                    >
                      <label class="flex cursor-pointer items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          class="h-3.5 w-3.5 accent-indigo-500"
                          :checked="engine.enabled"
                          @change="workspace.toggleSearchEngine(engine.id)"
                        />
                        <span class="truncate">{{ engine.name }}</span>
                      </label>
                      <button
                        v-if="auth.canEdit && engine.id.startsWith('engine-')"
                        type="button"
                        class="text-white/50 hover:text-rose-300"
                        @click="workspace.deleteSearchEngine(engine.id)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="auth.canEdit" class="space-y-2 rounded-2xl border border-white/12 bg-white/5 p-3.5">
                  <div class="font-medium text-white/90">添加自定义搜索引擎</div>
                  <div class="grid grid-cols-3 gap-2">
                    <input
                      v-model="newEngine.name"
                      type="text"
                      placeholder="名称（如 npm）"
                      class="rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-white outline-none"
                    />
                    <input
                      v-model="newEngine.shortLabel"
                      type="text"
                      maxlength="4"
                      placeholder="简称（可选）"
                      class="rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-white outline-none"
                    />
                    <button
                      type="button"
                      class="flex items-center justify-center gap-1 rounded-xl bg-indigo-500 font-medium text-white hover:bg-indigo-400"
                      @click="addCustomEngine"
                    >
                      <Plus class="h-3.5 w-3.5" />
                      添加
                    </button>
                  </div>
                  <input
                    v-model="newEngine.urlTemplate"
                    type="text"
                    placeholder="搜索 URL，使用 %s 占位，如 https://www.npmjs.com/search?q=%s"
                    class="w-full rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-white outline-none"
                  />
                </div>
              </div>
            </template>

            <!-- 云同步与备份 -->
            <template v-else-if="ui.settingsTab === 'sync'">
              <div class="space-y-4">
                <div class="rounded-2xl border border-white/12 bg-white/6 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="font-medium text-white">Cloudflare D1 云端同步</div>
                      <div class="mt-0.5 text-white/60">
                        当前版本：v{{ workspace.revision }} · 状态：{{ workspace.syncStatus }}
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        class="flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-1.5 hover:bg-white/20"
                        @click="workspace.pullFromCloud(false)"
                      >
                        <CloudDownload class="h-3.5 w-3.5" />
                        拉取云端
                      </button>
                      <button
                        v-if="auth.canEdit"
                        type="button"
                        class="flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1.5 font-medium text-white hover:bg-indigo-400"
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
                  </div>
                </div>

                <!-- 本地导入导出与书签迁移 -->
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/18"
                    @click="exportJson"
                  >
                    <Download class="h-3.5 w-3.5" />
                    导出本地 JSON
                  </button>

                  <label
                    v-if="auth.canEdit"
                    class="flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/18"
                  >
                    <Upload class="h-3.5 w-3.5" />
                    导入 JSON 备份
                    <input type="file" accept=".json" class="hidden" @change="importJson" />
                  </label>

                  <button
                    v-if="auth.canEdit"
                    type="button"
                    class="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/18"
                    @click="ui.showSettingsModal = false; ui.showBookmarkImportModal = true"
                  >
                    <BookmarkPlus class="h-3.5 w-3.5" />
                    导入浏览器书签 HTML
                  </button>

                  <button
                    v-if="auth.canEdit"
                    type="button"
                    class="flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3.5 py-2 text-rose-200 hover:bg-rose-500/35"
                    @click="workspace.resetSettingsOnly()"
                  >
                    <RotateCcw class="h-3.5 w-3.5" />
                    重置外观设置
                  </button>
                </div>

                <!-- 历史快照列表 -->
                <div v-if="auth.canEdit" class="space-y-2 border-t border-white/10 pt-4">
                  <div class="flex items-center gap-1.5 font-medium text-white/90">
                    <History class="h-4 w-4 text-indigo-300" />
                    云端历史快照（最近 30 条）
                  </div>

                  <div v-if="loadingBackups" class="py-4 text-center text-white/55">加载中...</div>
                  <div v-else-if="backups.length === 0" class="py-4 text-center text-white/55">
                    暂无历史快照，点击上方“立即同步并备份”可手动创建
                  </div>
                  <div v-else class="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    <div
                      v-for="bk in backups"
                      :key="bk.id"
                      class="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                    >
                      <div>
                        <div class="font-medium text-white">{{ bk.label }} (v{{ bk.revision }})</div>
                        <div class="text-[11px] text-white/55">{{ formatTime(bk.createdAt) }}</div>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          class="rounded-lg bg-indigo-500/80 px-2.5 py-1 text-[11px] text-white hover:bg-indigo-400"
                          @click="restoreBackup(bk.id)"
                        >
                          恢复
                        </button>
                        <button
                          type="button"
                          class="rounded-lg bg-white/10 p-1 text-white/60 hover:bg-rose-500/30 hover:text-rose-200"
                          @click="deleteBackup(bk.id)"
                        >
                          <Trash2 class="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
