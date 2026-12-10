<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  BookmarkPlus,
  Clock,
  Cloud,
  CloudDownload,
  CloudSun,
  CloudUpload,
  Download,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  LayoutPanelTop,
  Link2,
  Loader2,
  Palette,
  PanelLeft,
  Plus,
  Puzzle,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { ACCENT_COLORS, CLOCK_FONTS } from '@shared/presets'
import { fetchQWeatherCityLookup, resolveQWeatherConfig } from '@shared/qweather'
import type { BackupModuleKey } from '@shared/schema'
import SearchEngineIcon from '@/components/layout/SearchEngineIcon.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { isExtensionRuntime } from '@/utils/extension'
import {
  clearQWeatherUserConfig,
  readQWeatherUserForm,
  saveQWeatherUserConfig,
} from '@/utils/qweatherSettings'
import { resetWeatherCache } from '@/widgets/builtin/weather/weatherStore'

const ui = useUiStore()
const workspace = useWorkspaceStore()
const isExt = isExtensionRuntime()

const newEngine = reactive({
  name: '',
  urlTemplate: '',
  shortLabel: '',
})

// 和风天气（仅扩展模式生效；Web 版由服务端环境变量控制）
const qweatherForm = reactive(readQWeatherUserForm())
const showQWeatherKey = ref(false)
const qweatherChecking = ref(false)
const qweatherEnabled = computed(() => Boolean(qweatherForm.key.trim()))

async function checkQWeatherConnection() {
  const config = resolveQWeatherConfig(qweatherForm.key, qweatherForm.host)
  if (!config) {
    ui.notify('请先填写和风天气 API Key', 'error')
    return
  }
  qweatherChecking.value = true
  try {
    const items = await fetchQWeatherCityLookup('北京', config)
    if (items.length > 0) {
      ui.notify('连接成功，和风天气接口可用', 'success')
    } else {
      ui.notify('连接失败，请检查和风天气 Key、API Host 或套餐额度', 'error')
    }
  } finally {
    qweatherChecking.value = false
  }
}

function saveQWeatherConfig() {
  const saved = saveQWeatherUserConfig(qweatherForm)
  qweatherForm.key = saved.key
  qweatherForm.host = saved.host
  resetWeatherCache()
  ui.notify(
    saved.key ? '已保存和风天气配置，天气将优先使用和风数据' : '未填写 Key，天气继续使用免费 Open-Meteo',
    'success',
  )
}

function clearQWeatherConfig() {
  clearQWeatherUserConfig()
  qweatherForm.key = ''
  qweatherForm.host = ''
  resetWeatherCache()
  ui.notify('已清除和风天气配置，天气回退 Open-Meteo', 'success')
}

const exportModules = reactive<Record<BackupModuleKey, boolean>>({
  links: true,
  widgets: true,
  settings: true,
  searchEngines: true,
})

const webdavForm = reactive({
  enabled: workspace.webDavConfig.enabled,
  endpoint: workspace.webDavConfig.endpoint,
  username: workspace.webDavConfig.username,
  password: workspace.webDavConfig.password,
  remotePath: workspace.webDavConfig.remotePath,
  useProxy: workspace.webDavConfig.useProxy,
  autoSync: workspace.webDavConfig.autoSync,
})

const webdavAction = ref<'test' | 'push' | 'pull' | null>(null)
const webdavBusy = computed(() => webdavAction.value !== null)

const webdavStatusBadge = computed(() => {
  if (workspace.syncStatus === 'syncing') {
    return { text: '同步中', cls: 'bg-amber-500/15 text-amber-500 dark:text-amber-300' }
  }
  if (workspace.syncStatus === 'error') {
    return { text: '同步异常', cls: 'bg-rose-500/15 text-rose-500 dark:text-rose-300' }
  }
  if (workspace.syncStatus === 'synced') {
    return { text: '已同步', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' }
  }
  if (workspace.webDavConfig.enabled) {
    return { text: '已启用', cls: 'bg-indigo-500/15 text-indigo-500 dark:text-indigo-300' }
  }
  return { text: '未启用', cls: 'bg-slate-500/15 text-slate-500 dark:text-slate-300' }
})

watch(
  () => [ui.showSettingsModal, ui.settingsTab],
  ([open, tab]) => {
    if (open && tab === 'sync') {
      webdavForm.enabled = workspace.webDavConfig.enabled
      webdavForm.endpoint = workspace.webDavConfig.endpoint
      webdavForm.username = workspace.webDavConfig.username
      webdavForm.password = workspace.webDavConfig.password
      webdavForm.remotePath = workspace.webDavConfig.remotePath
      webdavForm.useProxy = workspace.webDavConfig.useProxy
      webdavForm.autoSync = workspace.webDavConfig.autoSync
    }
    if (open && tab === 'weather') {
      // 每次打开均重新读取本机配置，避免多标签页/其他入口修改后状态陈旧
      const saved = readQWeatherUserForm()
      qweatherForm.key = saved.key
      qweatherForm.host = saved.host
    }
  },
)

const tabs = [
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'layout', label: '布局', icon: LayoutPanelTop },
  { id: 'sidebar', label: '侧边栏', icon: PanelLeft },
  { id: 'icon', label: '图标', icon: LayoutGrid },
  { id: 'clock', label: '时钟', icon: Clock },
  { id: 'search', label: '搜索', icon: Search },
  { id: 'weather', label: '天气', icon: CloudSun },
  { id: 'sync', label: '备份', icon: Cloud },
]

const selectedExportModuleList = computed<BackupModuleKey[]>(() => {
  const keys: BackupModuleKey[] = ['links', 'widgets', 'settings', 'searchEngines']
  return keys.filter((k) => exportModules[k])
})

const exportModuleOptions: Array<{ key: BackupModuleKey; label: string; desc: string }> = [
  { key: 'links', label: '网站图标与分组', desc: '含 128×128 本地压缩上传图标' },
  { key: 'widgets', label: '小组件数据', desc: '倒数日、日历、天气等组件配置' },
  { key: 'settings', label: '外观与偏好设置', desc: '主题、时钟、布局（不含本机壁纸）' },
  { key: 'searchEngines', label: '搜索引擎', desc: '启用状态与自定义搜索引擎' },
]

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

function buildBackupFileName(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const timePart = `${pad(now.getHours())}_${pad(now.getMinutes())}`
  return `iTab_${datePart}_${timePart}.itabdata`
}

function exportBackup() {
  const modules = selectedExportModuleList.value
  if (modules.length === 0) {
    ui.notify('请至少勾选一项要导出的内容', 'info')
    return
  }
  const envelope = workspace.buildBackupEnvelope(modules)
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = buildBackupFileName()
  a.click()
  URL.revokeObjectURL(url)
  ui.notify('备份文件已导出，请妥善保存', 'success')
}

async function importBackup(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    workspace.importBackupData(JSON.parse(text))
  } catch {
    ui.notify('无法解析备份文件，请确认选择的是有效的 .itabdata 或 .json 文件', 'error')
  } finally {
    ;(e.target as HTMLInputElement).value = ''
  }
}

function onAutoSyncChange() {
  if (webdavForm.autoSync) {
    webdavForm.enabled = true
  }
}

function saveWebDavSettings(silent = false) {
  const endpoint = webdavForm.endpoint.trim()
  const enabled = Boolean(endpoint)
  webdavForm.enabled = enabled
  workspace.updateWebDavConfig({
    enabled,
    endpoint,
    username: webdavForm.username.trim(),
    password: webdavForm.password,
    remotePath: webdavForm.remotePath.trim() || '/itabs/workspace.itabdata',
    useProxy: webdavForm.useProxy,
    autoSync: enabled ? webdavForm.autoSync : false,
  })
  if (!silent) {
    ui.notify(
      enabled ? 'WebDAV 同步配置已保存到本机（不会随备份文件导出）' : '已清除 WebDAV 服务器地址并停用同步',
      'success',
    )
  }
}

async function runWebDavAction(action: 'test' | 'push' | 'pull') {
  if (action === 'pull') {
    if (!window.confirm('确认从 WebDAV 拉取备份并覆盖当前本地数据？（本机 IndexedDB 壁纸不受影响）')) {
      return
    }
  }
  saveWebDavSettings(true)
  webdavAction.value = action
  try {
    if (action === 'test') {
      const res = await workspace.testWebDavConnection()
      if (res.ok && !webdavForm.enabled && webdavForm.endpoint.trim()) {
        webdavForm.enabled = true
        saveWebDavSettings(true)
      }
    } else if (action === 'push') {
      await workspace.pushToWebDav(false)
      webdavForm.enabled = workspace.webDavConfig.enabled
    } else {
      await workspace.pullFromWebDav()
      webdavForm.enabled = workspace.webDavConfig.enabled
    }
  } finally {
    webdavAction.value = null
  }
}

function confirmResetSettings() {
  if (!window.confirm('确认重置外观与偏好设置？你的网站图标、分组和小组件数据会完整保留。')) return
  workspace.resetSettingsOnly()
}

function confirmResetIcons() {
  if (!window.confirm('确认将分组、网站图标和小组件（含倒数日等）恢复为初始默认状态？建议先导出备份。')) {
    return
  }
  workspace.resetIconsAndGroups()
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
            <p class="ui-text-muted text-[11px]">调参实时保存于本机 · 点击左侧空白或 ESC 收起</p>
          </div>
        </div>

        <!-- 抽屉主体：左侧紧凑导航 + 右侧设置区 -->
        <div class="flex min-h-0 flex-1">
          <nav class="ui-border flex w-[76px] shrink-0 flex-col gap-1 overflow-y-auto border-r p-2">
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
                    @click="workspace.updateSettings((s) => { s.theme = mode.id })"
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
                    @click="workspace.updateSettings((s) => { s.accentColor = color })"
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
                      @input="workspace.updateSettings((s) => { s.accentColor = ($event.target as HTMLInputElement).value })"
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
                    @input="workspace.updateSettings((s) => { s.wallpaper.blur = Number(($event.target as HTMLInputElement).value) })"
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
                    @input="workspace.updateSettings((s) => { s.wallpaper.maskOpacity = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>
              </section>
            </template>

            <!-- 布局与打开方式 -->
            <template v-else-if="ui.settingsTab === 'layout'">
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="ui-text font-medium">桌面模式</div>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    class="rounded-xl py-2 font-medium transition"
                    :class="workspace.settings.layoutMode === 'grid' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                    @click="workspace.updateSettings((s) => { s.layoutMode = 'grid' })"
                  >
                    网址导航模式
                  </button>
                  <button
                    type="button"
                    class="rounded-xl py-2 font-medium transition"
                    :class="workspace.settings.layoutMode === 'minimal' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                    @click="workspace.updateSettings((s) => { s.layoutMode = 'minimal' })"
                  >
                    极简模式
                  </button>
                </div>

                <label class="flex items-center justify-between pt-1">
                  <span class="ui-text-secondary">底部显示每日一言</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.showFooterQuote"
                    @change="workspace.updateSettings((s) => { s.showFooterQuote = ($event.target as HTMLInputElement).checked })"
                  />
                </label>
              </section>

              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="ui-text font-medium">打开方式</div>
                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">图标在新标签页打开</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.icon.openInNewTab"
                    @change="workspace.updateSettings((s) => { s.icon.openInNewTab = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">搜索结果在新标签页打开</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.search.openInNewTab"
                    @change="workspace.updateSettings((s) => { s.search.openInNewTab = ($event.target as HTMLInputElement).checked })"
                  />
                </label>
              </section>
            </template>

            <!-- 侧边栏 -->
            <template v-else-if="ui.settingsTab === 'sidebar'">
              <section class="ui-surface space-y-4 rounded-2xl p-4">
                <div class="flex items-center justify-between">
                  <span class="ui-text font-medium">停靠位置</span>
                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.sidebar.position === 'left' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'left' })"
                    >
                      左侧
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.sidebar.position === 'right' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.sidebar.position = 'right' })"
                    >
                      右侧
                    </button>
                  </div>
                </div>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>侧边栏宽度</span>
                    <span>{{ workspace.settings.sidebar.width }} px</span>
                  </div>
                  <input
                    type="range"
                    min="52"
                    max="112"
                    :value="workspace.settings.sidebar.width"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.sidebar.width = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>侧边栏不透明度</span>
                    <span>{{ Math.round(workspace.settings.sidebar.opacity * 100) }} %</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    :value="Math.round(workspace.settings.sidebar.opacity * 100)"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.sidebar.opacity = Number(($event.target as HTMLInputElement).value) / 100 })"
                  />
                </label>
              </section>

              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">自动隐藏侧边栏</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.sidebar.autoHide"
                    @change="workspace.updateSettings((s) => { s.sidebar.autoHide = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">鼠标滚轮切换分组</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.sidebar.wheelSwitch"
                    @change="workspace.updateSettings((s) => { s.sidebar.wheelSwitch = ($event.target as HTMLInputElement).checked })"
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
                      @click="workspace.updateSettings((s) => { s.icon.style = 'rounded' })"
                    >
                      圆角
                    </button>
                    <button
                      type="button"
                      class="rounded-xl px-3 py-1.5 font-medium"
                      :class="workspace.settings.icon.style === 'circle' ? 'ui-btn-accent' : 'ui-btn-secondary'"
                      @click="workspace.updateSettings((s) => { s.icon.style = 'circle' })"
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
                    min="44"
                    max="96"
                    :value="workspace.settings.icon.size"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.size = Number(($event.target as HTMLInputElement).value) })"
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
                    max="48"
                    :value="workspace.settings.icon.radius"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.radius = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <!-- 复刻 go.itab.link：列间距 / 行间距独立调节 + 行列同步开关 -->
                <label class="flex items-center justify-between pt-0.5">
                  <span class="ui-text-secondary">行列间距同步</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.icon.gapSync"
                    @change="
                      workspace.updateSettings((s) => {
                        s.icon.gapSync = ($event.target as HTMLInputElement).checked
                        if (s.icon.gapSync) {
                          s.icon.gapY = Math.max(16, s.icon.gapX)
                          s.icon.gap = s.icon.gapX
                        }
                      })
                    "
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>{{ workspace.settings.icon.gapSync ? '图标间距（行列同步）' : '列间距（左右）' }}</span>
                    <span>{{ workspace.settings.icon.gapX }} px</span>
                  </div>
                  <input
                    type="range"
                    :min="workspace.settings.icon.gapSync ? 16 : 10"
                    max="64"
                    :value="workspace.settings.icon.gapX"
                    class="w-full"
                    @input="
                      workspace.updateSettings((s) => {
                        const val = Number(($event.target as HTMLInputElement).value)
                        s.icon.gapX = val
                        s.icon.gap = val
                        if (s.icon.gapSync) s.icon.gapY = Math.max(16, val)
                      })
                    "
                  />
                </label>

                <label v-if="!workspace.settings.icon.gapSync" class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>行间距（上下）</span>
                    <span>{{ workspace.settings.icon.gapY }} px</span>
                  </div>
                  <input
                    type="range"
                    min="16"
                    max="64"
                    :value="workspace.settings.icon.gapY"
                    class="w-full"
                    @input="
                      workspace.updateSettings((s) => {
                        s.icon.gapY = Number(($event.target as HTMLInputElement).value)
                      })
                    "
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
                    max="1800"
                    step="20"
                    :value="workspace.settings.icon.maxWidth"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.maxWidth = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>图标不透明度</span>
                    <span>{{ Math.round(workspace.settings.icon.opacity * 100) }} %</span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="100"
                    :value="Math.round(workspace.settings.icon.opacity * 100)"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.opacity = Number(($event.target as HTMLInputElement).value) / 100 })"
                  />
                </label>

                <!-- 对标 go.itab.link：自由布局开关（关闭自动整理，图标保留自定义坐标） -->
                <div class="ui-border flex items-center justify-between gap-3 border-t pt-3">
                  <div>
                    <div class="ui-text font-medium">自由布局</div>
                    <div class="ui-text-muted mt-0.5 text-[11px] leading-4">
                      开启后可把图标拖到任意空格并固定位置；关闭则自动紧凑整理
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    class="h-4 w-4 shrink-0"
                    :checked="!workspace.settings.icon.autoSort"
                    @change="workspace.setAutoSort(!($event.target as HTMLInputElement).checked)"
                  />
                </div>
              </section>

              <section class="ui-surface space-y-3.5 rounded-2xl p-4">
                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">显示图标名称</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.icon.showLabel"
                    @change="workspace.updateSettings((s) => { s.icon.showLabel = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label v-if="workspace.settings.icon.showLabel" class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>图标名称字号</span>
                    <span>{{ workspace.settings.icon.labelSize }} px</span>
                  </div>
                  <input
                    type="range"
                    min="11"
                    max="16"
                    :value="workspace.settings.icon.labelSize"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.icon.labelSize = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <div class="ui-border flex items-center justify-between gap-3 border-t pt-3">
                  <div>
                    <div class="ui-text flex items-center gap-1 font-medium">
                      <Sparkles class="h-3.5 w-3.5" style="color: var(--accent-color)" />
                      一键升级官网高清图标
                    </div>
                    <div class="ui-text-muted mt-0.5 text-[11px]">将纯色文字与旧外链图标统一升级为边缘代理高清图标</div>
                  </div>
                  <button
                    type="button"
                    class="ui-btn-accent shrink-0 rounded-xl px-3 py-1.5 font-medium"
                    @click="workspace.upgradeTextIconsToFavicon()"
                  >
                    统一升级
                  </button>
                </div>
              </section>
            </template>

            <!-- 时间与日期 -->
            <template v-else-if="ui.settingsTab === 'clock'">
              <section class="ui-surface space-y-3.5 rounded-2xl p-4">
                <div class="ui-text font-medium">时间与日期显示</div>
                <div class="grid grid-cols-2 gap-2.5">
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示时钟</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.show"
                      @change="workspace.updateSettings((s) => { s.clock.show = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>24 小时制</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.hour24"
                      @change="workspace.updateSettings((s) => { s.clock.hour24 = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示秒数</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showSeconds"
                      @change="workspace.updateSettings((s) => { s.clock.showSeconds = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示日期</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showDate"
                      @change="workspace.updateSettings((s) => { s.clock.showDate = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示星期</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showWeekday"
                      @change="workspace.updateSettings((s) => { s.clock.showWeekday = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                  <label class="ui-btn-secondary flex items-center justify-between rounded-xl px-3 py-2">
                    <span>显示农历</span>
                    <input
                      type="checkbox"
                      class="h-4 w-4"
                      :checked="workspace.settings.clock.showLunar"
                      @change="workspace.updateSettings((s) => { s.clock.showLunar = ($event.target as HTMLInputElement).checked })"
                    />
                  </label>
                </div>

                <label class="flex items-center justify-between pt-0.5">
                  <span class="ui-text-secondary">时钟字体加粗</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.clock.bold"
                    @change="workspace.updateSettings((s) => { s.clock.bold = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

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
                    @input="workspace.updateSettings((s) => { s.clock.fontSize = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="font in CLOCK_FONTS"
                    :key="font.id"
                    type="button"
                    class="rounded-xl px-3 py-1.5 font-medium"
                    :class="workspace.settings.clock.fontFamily === font.id ? 'ui-btn-accent' : 'ui-btn-secondary'"
                    @click="workspace.updateSettings((s) => { s.clock.fontFamily = font.id })"
                  >
                    {{ font.label }}
                  </button>
                </div>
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
                    @change="workspace.updateSettings((s) => { s.search.show = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">启用实时搜索联想</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.search.showSuggest"
                    @change="workspace.updateSettings((s) => { s.search.showSuggest = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label class="flex items-center justify-between">
                  <span class="ui-text-secondary">显示最近搜索历史</span>
                  <input
                    type="checkbox"
                    class="h-4 w-4"
                    :checked="workspace.settings.search.showHistory"
                    @change="workspace.updateSettings((s) => { s.search.showHistory = ($event.target as HTMLInputElement).checked })"
                  />
                </label>

                <label class="block space-y-1.5 pt-1">
                  <div class="ui-text-secondary flex justify-between">
                    <span>搜索栏高度</span>
                    <span>{{ workspace.settings.search.height }} px</span>
                  </div>
                  <input
                    type="range"
                    min="36"
                    max="60"
                    :value="workspace.settings.search.height"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.search.height = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>搜索栏圆角</span>
                    <span>{{ workspace.settings.search.radius }} px</span>
                  </div>
                  <input
                    type="range"
                    min="8"
                    max="32"
                    :value="workspace.settings.search.radius"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.search.radius = Number(($event.target as HTMLInputElement).value) })"
                  />
                </label>

                <label class="block space-y-1.5">
                  <div class="ui-text-secondary flex justify-between">
                    <span>搜索栏透明度</span>
                    <span>{{ Math.round(workspace.settings.search.opacity * 100) }} %</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="90"
                    :value="Math.round(workspace.settings.search.opacity * 100)"
                    class="w-full"
                    @input="workspace.updateSettings((s) => { s.search.opacity = Number(($event.target as HTMLInputElement).value) / 100 })"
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
                      <SearchEngineIcon :engine="engine" :size="15" />
                      <span class="truncate">{{ engine.name }}</span>
                    </label>
                    <button
                      v-if="engine.id.startsWith('engine-')"
                      type="button"
                      class="ui-text-muted hover:text-rose-500"
                      @click="workspace.deleteSearchEngine(engine.id)"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>

              <section class="ui-surface space-y-2.5 rounded-2xl p-4">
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

            <!-- 天气数据源与和风天气 -->
            <template v-else-if="ui.settingsTab === 'weather'">
              <section class="ui-surface space-y-2 rounded-2xl p-4">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <CloudSun class="h-4 w-4 shrink-0" style="color: var(--accent-color)" />
                    <div class="ui-text font-medium">天气数据源</div>
                  </div>
                  <span
                    class="rounded-full px-2 py-0.5 text-[10px] font-medium"
                    :class="
                      isExt && qweatherEnabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-slate-500/15 text-slate-500 dark:text-slate-300'
                    "
                  >
                    {{ isExt ? (qweatherEnabled ? '和风天气' : 'Open-Meteo') : '由服务端决定' }}
                  </span>
                </div>
                <p class="ui-text-muted text-[11px] leading-relaxed">
                  {{
                    isExt
                      ? '扩展默认使用免费、免 Key 的 Open-Meteo。填入自己的和风天气 API Key 后会优先请求和风接口，请求失败时自动回退 Open-Meteo。'
                      : '网页版的天气由部署方的 Cloudflare Worker 统一请求，数据源取决于服务端是否配置 QWEATHER_KEY 环境变量；浏览器端不需要也不能填写 Key。'
                  }}
                </p>
              </section>

              <template v-if="isExt">
                <section class="ui-surface space-y-3 rounded-2xl p-4">
                  <div class="ui-text font-medium">和风天气 API Key</div>

                  <label class="block space-y-1.5">
                    <div class="ui-text-secondary flex items-center justify-between gap-2">
                      <span>API Key</span>
                      <span class="ui-text-muted text-[10px]">{{ qweatherEnabled ? '已填写' : '未填写' }}</span>
                    </div>
                    <div class="flex gap-2">
                      <input
                        v-model="qweatherForm.key"
                        :type="showQWeatherKey ? 'text' : 'password'"
                        placeholder="和风天气控制台 → 项目管理 → API KEY"
                        class="ui-input w-full rounded-xl px-3 py-2"
                        autocomplete="off"
                        spellcheck="false"
                      />
                      <button
                        type="button"
                        class="ui-btn-secondary shrink-0 rounded-xl px-3 py-2"
                        @click="showQWeatherKey = !showQWeatherKey"
                      >
                        {{ showQWeatherKey ? '隐藏' : '显示' }}
                      </button>
                    </div>
                  </label>

                  <label class="block space-y-1.5">
                    <div class="ui-text-secondary">API Host（可选）</div>
                    <input
                      v-model="qweatherForm.host"
                      type="text"
                      placeholder="如 n84wcxcjh2.re.qweatherapi.com，留空使用 devapi.qweather.com"
                      class="ui-input w-full rounded-xl px-3 py-2"
                      autocomplete="off"
                      spellcheck="false"
                    />
                  </label>

                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      class="ui-btn-accent flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                      @click="saveQWeatherConfig"
                    >
                      <Save class="h-3.5 w-3.5" />
                      保存
                    </button>
                    <button
                      type="button"
                      class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium disabled:opacity-60"
                      :disabled="qweatherChecking"
                      @click="checkQWeatherConnection"
                    >
                      <Loader2 v-if="qweatherChecking" class="h-3.5 w-3.5 animate-spin" />
                      <CloudSun v-else class="h-3.5 w-3.5" />
                      检测连接
                    </button>
                    <button
                      type="button"
                      class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                      @click="clearQWeatherConfig"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                      清除
                    </button>
                  </div>

                  <p class="ui-text-muted text-[11px] leading-relaxed">
                    Key 只保存在本机浏览器（localStorage），不会写入备份文件，也不会发送给任何开发者服务器；天气请求由扩展直接发往和风天气接口。
                  </p>
                </section>

                <section class="ui-surface space-y-2 rounded-2xl p-4">
                  <div class="ui-text font-medium">如何获取</div>
                  <p class="ui-text-muted text-[11px] leading-relaxed">
                    登录 console.qweather.com，在「项目管理」创建项目后复制 API KEY 与 API Host 填入上方即可；不填写也可以完整使用天气功能。
                  </p>
                </section>
              </template>
            </template>

            <!-- 备份与恢复 + WebDAV 同步预留 -->
            <template v-else-if="ui.settingsTab === 'sync'">
              <!-- 本地存储概览 -->
              <section class="ui-surface space-y-2 rounded-2xl p-4">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <Puzzle v-if="isExt" class="h-4 w-4 shrink-0" style="color: var(--accent-color)" />
                    <HardDrive v-else class="h-4 w-4 shrink-0" style="color: var(--accent-color)" />
                    <div class="ui-text font-medium">
                      {{ isExt ? '浏览器插件模式（免服务端）' : '纯本地存储模式' }}
                    </div>
                  </div>
                  <span
                    v-if="isExt"
                    class="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-500 dark:text-indigo-300"
                  >
                    MV3 扩展
                  </span>
                </div>
                <p class="ui-text-muted text-[11px] leading-relaxed">
                  {{
                    isExt
                      ? '当前以浏览器扩展原生运行，无需部署任何后端即可直接获取图标、天气、壁纸与搜索联想；备份文件（.itabdata）与 WebDAV 同步与 Cloudflare 网页版完全互通。'
                      : '设置、网站、压缩图标与倒数日等数据全部保存在本机浏览器，无需账号且不经过服务器。清理浏览器数据前请导出备份。'
                  }}
                </p>
                <div class="ui-text-secondary text-[11px]">
                  本地修订：#{{ workspace.localRevision }} · 最近保存：{{ formatTime(workspace.updatedAt) }}
                </div>
              </section>

              <!-- 分模块导出与导入（对标 go.itab.link） -->
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div>
                  <div class="ui-text font-medium">本地备份与恢复</div>
                  <div class="ui-text-muted mt-0.5 text-[11px]">
                    勾选需要导出的模块（导出为 .itabdata 纯 JSON 文件，支持跨浏览器恢复）
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-1.5">
                  <label
                    v-for="opt in exportModuleOptions"
                    :key="opt.key"
                    class="ui-btn-secondary flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2"
                  >
                    <div class="min-w-0">
                      <div class="ui-text font-medium">{{ opt.label }}</div>
                      <div class="ui-text-muted truncate text-[10px]">{{ opt.desc }}</div>
                    </div>
                    <input
                      v-model="exportModules[opt.key]"
                      type="checkbox"
                      class="h-4 w-4 shrink-0"
                    />
                  </label>
                </div>

                <div class="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    class="ui-btn-accent flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-medium"
                    @click="exportBackup"
                  >
                    <Download class="h-3.5 w-3.5" />
                    导出本地数据
                  </button>

                  <label
                    class="ui-btn-secondary flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                  >
                    <Upload class="h-3.5 w-3.5" />
                    导入备份数据
                    <input type="file" accept=".itabdata,.json" class="hidden" @change="importBackup" />
                  </label>

                  <button
                    type="button"
                    class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium"
                    @click="ui.showSettingsModal = false; ui.showBookmarkImportModal = true"
                  >
                    <BookmarkPlus class="h-3.5 w-3.5" />
                    {{ isExt ? '导入浏览器书签' : '导入书签 HTML' }}
                  </button>
                </div>
              </section>

              <!-- WebDAV 跨设备同步 -->
              <section class="ui-surface space-y-3 rounded-2xl p-4">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5">
                    <Cloud class="h-4 w-4" style="color: var(--accent-color)" />
                    <span class="ui-text font-medium">WebDAV 跨设备同步</span>
                  </div>
                  <span
                    class="rounded-full px-2 py-0.5 text-[10px] font-medium"
                    :class="webdavStatusBadge.cls"
                  >
                    {{ webdavStatusBadge.text }}
                  </span>
                </div>

                <p class="ui-text-muted text-[11px] leading-relaxed">
                  支持坚果云、Alist、Nextcloud 或自建 NAS。凭据仅保存在本机浏览器，绝不写入导出备份文件，站点服务端零存储。
                </p>

                <div
                  v-if="workspace.webDavConfig.lastSyncAt"
                  class="ui-text-secondary text-[11px]"
                >
                  最近同步：{{ formatTime(workspace.webDavConfig.lastSyncAt) }}
                </div>

                <div
                  v-if="workspace.lastSyncError"
                  class="rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] leading-relaxed text-rose-500 dark:text-rose-300"
                >
                  {{ workspace.lastSyncError }}
                </div>

                <div class="space-y-2">
                  <input
                    v-model="webdavForm.endpoint"
                    type="url"
                    placeholder="服务器地址，如 https://dav.jianguoyun.com/dav/"
                    class="ui-input w-full rounded-xl px-3 py-2"
                  />
                  <div class="grid grid-cols-2 gap-2">
                    <input
                      v-model="webdavForm.username"
                      type="text"
                      autocomplete="off"
                      placeholder="用户名 / 邮箱"
                      class="ui-input rounded-xl px-3 py-2"
                    />
                    <input
                      v-model="webdavForm.password"
                      type="password"
                      autocomplete="off"
                      placeholder="应用密码"
                      class="ui-input rounded-xl px-3 py-2"
                    />
                  </div>
                  <input
                    v-model="webdavForm.remotePath"
                    type="text"
                    placeholder="远程备份路径，如 /itabs/workspace.itabdata"
                    class="ui-input w-full rounded-xl px-3 py-2"
                  />

                  <div
                    v-if="isExt"
                    class="ui-btn-secondary rounded-xl px-3 py-2 text-[11px] leading-relaxed"
                  >
                    <div class="ui-text font-medium">浏览器插件原生直连</div>
                    <div class="ui-text-muted mt-0.5 text-[10px]">
                      扩展具备原生跨域能力，无需中转代理，坚果云、Alist、Nextcloud 与局域网 NAS 均可直接连接
                    </div>
                  </div>
                  <label v-else class="flex cursor-pointer items-center justify-between pt-1">
                    <div>
                      <div class="ui-text-secondary">经由站点无状态代理转发</div>
                      <div class="ui-text-muted text-[10px]">推荐开启以解决坚果云等跨域限制；访问内网 NAS 请关闭走直连</div>
                    </div>
                    <input
                      v-model="webdavForm.useProxy"
                      type="checkbox"
                      class="h-4 w-4 shrink-0"
                    />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between pt-0.5">
                    <div>
                      <div class="ui-text-secondary">修改后自动上传同步</div>
                      <div class="ui-text-muted text-[10px]">本地变更停止 2 秒后自动静默推送至 WebDAV</div>
                    </div>
                    <input
                      v-model="webdavForm.autoSync"
                      type="checkbox"
                      class="h-4 w-4 shrink-0"
                      @change="onAutoSyncChange"
                    />
                  </label>
                </div>

                <div class="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    :disabled="webdavBusy"
                    class="ui-btn-accent flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="saveWebDavSettings(false)"
                  >
                    <Save class="h-3.5 w-3.5" />
                    保存配置
                  </button>
                  <button
                    type="button"
                    :disabled="webdavBusy"
                    class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="runWebDavAction('test')"
                  >
                    <Loader2 v-if="webdavAction === 'test'" class="h-3.5 w-3.5 animate-spin" />
                    <Link2 v-else class="h-3.5 w-3.5" />
                    测试连接
                  </button>
                  <button
                    type="button"
                    :disabled="webdavBusy"
                    class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="runWebDavAction('push')"
                  >
                    <Loader2 v-if="webdavAction === 'push'" class="h-3.5 w-3.5 animate-spin" />
                    <CloudUpload v-else class="h-3.5 w-3.5" />
                    上传同步
                  </button>
                  <button
                    type="button"
                    :disabled="webdavBusy"
                    class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium"
                    @click="runWebDavAction('pull')"
                  >
                    <Loader2 v-if="webdavAction === 'pull'" class="h-3.5 w-3.5 animate-spin" />
                    <CloudDownload v-else class="h-3.5 w-3.5" />
                    拉取恢复
                  </button>
                </div>
              </section>

              <!-- 拆分重置（对标 go.itab.link：重置设置与重置图标分离） -->
              <section class="ui-surface space-y-2.5 rounded-2xl p-4">
                <div class="ui-text font-medium">重置数据</div>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-2 font-medium text-amber-600 hover:bg-amber-500/25 dark:text-amber-300"
                    @click="confirmResetSettings"
                  >
                    <RotateCcw class="h-3.5 w-3.5" />
                    重置外观设置
                  </button>
                  <button
                    type="button"
                    class="flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 font-medium text-rose-500 hover:bg-rose-500/25 dark:text-rose-300"
                    @click="confirmResetIcons"
                  >
                    <RotateCcw class="h-3.5 w-3.5" />
                    重置图标与分组
                  </button>
                </div>
              </section>
            </template>
          </div>
        </div>
      </aside>
    </div>
  </Transition>
</template>
