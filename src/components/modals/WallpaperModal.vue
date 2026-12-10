<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Download, HardDrive, Loader2, Sliders, Trash2, Upload } from 'lucide-vue-next'
import { PRESET_GRADIENTS } from '@shared/presets'
import { DEFAULT_WALLPAPER_GRADIENT, type BingWallpaperItem } from '@shared/schema'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'
import { isExtensionRuntime } from '@/utils/extension'
import {
  deleteLocalWallpaper,
  downloadLocalWallpaper,
  listLocalWallpapers,
  MAX_LOCAL_WALLPAPERS,
  saveLocalWallpaper,
  type LocalWallpaperEntry,
} from '@/utils/localMedia'

const ui = useUiStore()
const workspace = useWorkspaceStore()
const isExt = isExtensionRuntime()

const activeTab = ref<'bing' | 'gradient' | 'local' | 'url'>('bing')
const bingItems = ref<BingWallpaperItem[]>([])
const loadingBing = ref(false)
const localAssets = ref<LocalWallpaperEntry[]>([])
const loadingLocal = ref(false)
const uploading = ref(false)
const customUrl = ref('')
const solidColor = ref('#0f172a')

const canDownloadCurrent = computed(() => {
  const wp = workspace.settings.wallpaper
  if (wp.mode === 'bing') return Boolean(wp.value || bingItems.value[0]?.url)
  if (wp.mode === 'url' || wp.mode === 'local') return Boolean(wp.value)
  return false
})

async function loadBing() {
  loadingBing.value = true
  try {
    const res = await api.getBingWallpapers()
    bingItems.value = res.items
  } catch {
    bingItems.value = []
  } finally {
    loadingBing.value = false
  }
}

async function loadLocalWallpapers() {
  loadingLocal.value = true
  try {
    localAssets.value = await listLocalWallpapers()
  } catch {
    localAssets.value = []
  } finally {
    loadingLocal.value = false
  }
}

watch(
  () => ui.showWallpaperModal,
  (open) => {
    if (!open) return
    if (workspace.settings.wallpaper.mode === 'url') {
      customUrl.value = workspace.settings.wallpaper.value
    }
    void loadBing()
    void loadLocalWallpapers()
  },
)

function applyWallpaper(
  mode: 'bing' | 'gradient' | 'solid' | 'url' | 'local',
  value: string,
  bingAutoUpdate = false,
) {
  workspace.updateSettings((s) => {
    s.wallpaper.mode = mode
    s.wallpaper.value = value
    s.wallpaper.bingAutoUpdate = bingAutoUpdate
  })
  ui.notify('已应用新壁纸', 'success', 1400)
}

async function onUploadWallpaper(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  try {
    const entry = await saveLocalWallpaper(file)
    localAssets.value = [entry, ...localAssets.value]
    applyWallpaper('local', entry.refUrl)
    ui.notify('已保存到本机壁纸库', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '壁纸保存失败', 'error')
  } finally {
    uploading.value = false
    ;(e.target as HTMLInputElement).value = ''
  }
}

async function removeLocalWallpaper(entry: LocalWallpaperEntry) {
  try {
    await deleteLocalWallpaper(entry.id)
    localAssets.value = localAssets.value.filter((a) => a.id !== entry.id)
    if (
      workspace.settings.wallpaper.mode === 'local' &&
      workspace.settings.wallpaper.value === entry.refUrl
    ) {
      workspace.updateSettings((s) => {
        s.wallpaper.mode = 'gradient'
        s.wallpaper.value = DEFAULT_WALLPAPER_GRADIENT
      })
    }
    ui.notify('已删除本地壁纸', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '删除失败', 'error')
  }
}

async function downloadCurrentWallpaper() {
  const wp = workspace.settings.wallpaper
  if (wp.mode === 'local') {
    const ok = await downloadLocalWallpaper(wp.value)
    if (!ok) ui.notify('当前本地壁纸不存在，无法下载', 'error')
    return
  }
  const url = wp.mode === 'bing' ? wp.value || bingItems.value[0]?.url || '' : wp.value
  if (!url) return
  window.open(url, '_blank', 'noopener,noreferrer')
}

function openLiveAdjust() {
  ui.showWallpaperModal = false
  ui.showWallpaperAdjustBar = true
}

function onBlurChange(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.blur = val
  })
}

function onMaskChange(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.maskOpacity = val
  })
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showWallpaperModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      @click.self="ui.showWallpaperModal = false"
    >
      <div class="glass-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl shadow-2xl">
        <div class="ui-border flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="ui-text text-base font-semibold">壁纸库</h2>
            <div class="flex gap-1 text-xs">
              <button
                v-for="tab in [
                  { id: 'bing', label: '必应每日' },
                  { id: 'gradient', label: '渐变与纯色' },
                  { id: 'local', label: '本地壁纸' },
                  { id: 'url', label: '在线链接' },
                ] as const"
                :key="tab.id"
                type="button"
                class="rounded-xl px-3 py-1.5 font-medium transition"
                :class="activeTab === tab.id ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
                @click="activeTab = tab.id"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="canDownloadCurrent"
              type="button"
              class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
              title="下载当前壁纸原图"
              @click="downloadCurrentWallpaper"
            >
              <Download class="h-3.5 w-3.5" />
              下载壁纸
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-6">
          <!-- 必应每日壁纸 -->
          <div v-if="activeTab === 'bing'" class="space-y-4">
            <div class="ui-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
              <div>
                <div class="ui-text font-medium">每日自动跟随必应官方高清壁纸</div>
                <div class="ui-text-muted mt-0.5">
                  {{ isExt ? '由扩展直连必应官方接口并本地缓存加速，打开即享高清壁纸' : '由边缘节点无状态缓存加速，打开即享高清壁纸' }}
                </div>
              </div>
              <button
                type="button"
                class="ui-btn-accent shrink-0 rounded-xl px-3.5 py-1.5 font-medium"
                @click="applyWallpaper('bing', bingItems[0]?.url || '', true)"
              >
                开启每日自动更新
              </button>
            </div>

            <div v-if="loadingBing" class="flex justify-center py-12">
              <Loader2 class="h-6 w-6 animate-spin" style="color: var(--accent-color)" />
            </div>

            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <button
                v-for="item in bingItems"
                :key="item.url"
                type="button"
                class="ui-border group relative aspect-video overflow-hidden rounded-2xl border text-left transition hover:scale-[1.02]"
                @click="applyWallpaper('bing', item.url, false)"
              >
                <img :src="item.thumbUrl" :alt="item.title" class="h-full w-full object-cover" loading="lazy" />
                <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2.5">
                  <div class="truncate text-xs font-medium text-white">{{ item.title }}</div>
                  <div class="truncate text-[10px] text-white/70">{{ item.date }}</div>
                </div>
              </button>
            </div>
          </div>

          <!-- 渐变与纯色 -->
          <div v-else-if="activeTab === 'gradient'" class="space-y-5">
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                v-for="grad in PRESET_GRADIENTS"
                :key="grad.name"
                type="button"
                class="relative flex aspect-video items-end rounded-2xl border border-white/15 p-3 text-left transition hover:scale-[1.02]"
                :style="{ background: grad.value }"
                @click="applyWallpaper('gradient', grad.value)"
              >
                <span class="text-xs font-medium text-white drop-shadow">{{ grad.name }}</span>
                <Check
                  v-if="workspace.settings.wallpaper.value === grad.value"
                  class="absolute top-2.5 right-2.5 h-4 w-4 text-white"
                />
              </button>
            </div>

            <div class="ui-surface flex items-center gap-3 rounded-2xl p-4 text-xs">
              <span class="ui-text-secondary">自定义纯色背景：</span>
              <input v-model="solidColor" type="color" class="h-8 w-12 cursor-pointer rounded bg-transparent" />
              <button
                type="button"
                class="ui-btn-accent rounded-xl px-3.5 py-1.5 font-medium"
                @click="applyWallpaper('solid', solidColor)"
              >
                应用纯色
              </button>
            </div>
          </div>

          <!-- 本地壁纸（对标 go.itab.link：仅保存在本机 IndexedDB，最多 7 张，不同步） -->
          <div v-else-if="activeTab === 'local'" class="space-y-4">
            <div class="ui-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
              <div class="flex items-start gap-2.5">
                <HardDrive class="mt-0.5 h-4 w-4 shrink-0" style="color: var(--accent-color)" />
                <div>
                  <div class="ui-text font-medium">
                    本机壁纸库（{{ localAssets.length }} / {{ MAX_LOCAL_WALLPAPERS }}）
                  </div>
                  <div class="ui-text-muted mt-0.5">
                    仅保存在本机浏览器 IndexedDB，最多 {{ MAX_LOCAL_WALLPAPERS }} 张，不占用服务器空间，不随导出或同步迁移
                  </div>
                </div>
              </div>
            </div>

            <label
              class="ui-surface ui-text-secondary flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-dashed py-5 text-xs font-medium transition hover:opacity-90"
              :class="localAssets.length >= MAX_LOCAL_WALLPAPERS ? 'pointer-events-none opacity-50' : ''"
            >
              <Loader2 v-if="uploading" class="h-4 w-4 animate-spin" />
              <Upload v-else class="h-4 w-4" />
              {{
                localAssets.length >= MAX_LOCAL_WALLPAPERS
                  ? `已达本机壁纸上限（${MAX_LOCAL_WALLPAPERS} 张），请先删除旧壁纸`
                  : '选择本地图片设为壁纸（支持 JPG / PNG / WebP / GIF，最大 12MB）'
              }}
              <input
                type="file"
                accept="image/*"
                class="hidden"
                :disabled="localAssets.length >= MAX_LOCAL_WALLPAPERS || uploading"
                @change="onUploadWallpaper"
              />
            </label>

            <div v-if="loadingLocal" class="flex justify-center py-8">
              <Loader2 class="h-5 w-5 animate-spin" style="color: var(--accent-color)" />
            </div>

            <div v-else-if="localAssets.length === 0" class="ui-text-muted py-8 text-center text-xs">
              还没有添加本地壁纸，点击上方区域选择图片即可离线秒开
            </div>

            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div
                v-for="asset in localAssets"
                :key="asset.id"
                class="ui-border group relative aspect-video overflow-hidden rounded-2xl border"
                :class="
                  workspace.settings.wallpaper.mode === 'local' &&
                  workspace.settings.wallpaper.value === asset.refUrl
                    ? 'ring-2 ring-[var(--accent-color)]'
                    : ''
                "
              >
                <img
                  :src="asset.previewUrl"
                  :alt="asset.filename || '本地壁纸'"
                  class="h-full w-full cursor-pointer object-cover transition group-hover:scale-105"
                  @click="applyWallpaper('local', asset.refUrl)"
                />
                <div class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-2.5 py-2">
                  <div class="truncate text-[11px] font-medium text-white">{{ asset.filename }}</div>
                  <div class="text-[10px] text-white/70">{{ formatBytes(asset.sizeBytes) }}</div>
                </div>
                <Check
                  v-if="
                    workspace.settings.wallpaper.mode === 'local' &&
                    workspace.settings.wallpaper.value === asset.refUrl
                  "
                  class="pointer-events-none absolute top-2 left-2 h-4 w-4 text-white drop-shadow"
                />
                <button
                  type="button"
                  aria-label="删除壁纸"
                  class="absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-rose-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500 hover:text-white"
                  title="删除本地壁纸"
                  @click.stop="removeLocalWallpaper(asset)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- 在线图片 URL -->
          <div v-else class="space-y-4">
            <label class="ui-text-secondary block text-xs">输入在线高清图片直链 URL（可随备份迁移）</label>
            <div class="flex gap-2">
              <input
                v-model="customUrl"
                type="url"
                placeholder="https://images.unsplash.com/..."
                class="ui-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                class="ui-btn-accent rounded-xl px-5 py-2 text-xs font-medium"
                @click="customUrl.trim() && applyWallpaper('url', customUrl.trim())"
              >
                应用
              </button>
            </div>
          </div>
        </div>

        <!-- 底部内聚：模糊度 / 遮罩实时调节条 -->
        <div class="ui-border flex flex-wrap items-center gap-4 border-t px-6 py-3.5 text-xs">
          <label class="flex min-w-[160px] flex-1 items-center gap-2.5">
            <span class="ui-text-secondary shrink-0">模糊度 {{ workspace.settings.wallpaper.blur }}px</span>
            <input
              type="range"
              min="0"
              max="40"
              :value="workspace.settings.wallpaper.blur"
              class="w-full"
              @input="onBlurChange"
            />
          </label>
          <label class="flex min-w-[160px] flex-1 items-center gap-2.5">
            <span class="ui-text-secondary shrink-0">遮罩 {{ workspace.settings.wallpaper.maskOpacity }}%</span>
            <input
              type="range"
              min="0"
              max="90"
              :value="workspace.settings.wallpaper.maskOpacity"
              class="w-full"
              @input="onMaskChange"
            />
          </label>
          <button
            type="button"
            class="ui-btn-secondary flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5"
            @click="openLiveAdjust"
          >
            <Sliders class="h-3.5 w-3.5" />
            收起预览桌面
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>
