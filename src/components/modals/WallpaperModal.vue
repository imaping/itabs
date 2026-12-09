<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Download, Loader2, Sliders, Trash2, Upload, X } from 'lucide-vue-next'
import { PRESET_GRADIENTS } from '@shared/presets'
import type { BingWallpaperItem, MediaAssetSummary } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeTab = ref<'bing' | 'gradient' | 'r2' | 'url'>('bing')
const bingItems = ref<BingWallpaperItem[]>([])
const loadingBing = ref(false)
const r2Assets = ref<MediaAssetSummary[]>([])
const loadingR2 = ref(false)
const uploading = ref(false)
const customUrl = ref('')
const solidColor = ref('#0f172a')

const downloadableWallpaperUrl = computed(() => {
  const wp = workspace.settings.wallpaper
  if (wp.mode === 'bing') return wp.value || bingItems.value[0]?.url || ''
  if (wp.mode === 'url' || wp.mode === 'r2') return wp.value
  return ''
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

async function loadR2Wallpapers() {
  if (!auth.canEdit) return
  loadingR2.value = true
  try {
    const res = await api.listMedia('wallpaper')
    r2Assets.value = res.assets
  } catch {
    r2Assets.value = []
  } finally {
    loadingR2.value = false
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
    if (auth.canEdit) void loadR2Wallpapers()
  },
)

function applyWallpaper(
  mode: 'bing' | 'gradient' | 'solid' | 'url' | 'r2',
  value: string,
  bingAutoUpdate = false,
) {
  workspace.updateSettings((s) => {
    s.wallpaper.mode = mode
    s.wallpaper.value = value
    s.wallpaper.bingAutoUpdate = bingAutoUpdate
  }, true)
  ui.notify('已应用新壁纸', 'success', 1400)
}

async function onUploadWallpaper(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  try {
    const { asset } = await api.uploadMedia(file, 'wallpaper')
    r2Assets.value = [asset, ...r2Assets.value]
    applyWallpaper('r2', asset.url)
    ui.notify('壁纸已上传至 Cloudflare R2', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '壁纸上传失败', 'error')
  } finally {
    uploading.value = false
    ;(e.target as HTMLInputElement).value = ''
  }
}

async function deleteR2Wallpaper(id: string) {
  try {
    await api.deleteMedia(id)
    r2Assets.value = r2Assets.value.filter((a) => a.id !== id)
    ui.notify('已从 R2 删除壁纸', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '删除失败', 'error')
  }
}

function downloadCurrentWallpaper() {
  if (!downloadableWallpaperUrl.value) return
  window.open(downloadableWallpaperUrl.value, '_blank', 'noopener,noreferrer')
}

function openLiveAdjust() {
  ui.showWallpaperModal = false
  ui.showWallpaperAdjustBar = true
}

function onBlurChange(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.blur = val
  }, true)
}

function onMaskChange(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  workspace.updateSettings((s) => {
    s.wallpaper.maskOpacity = val
  }, true)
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
                  { id: 'r2', label: 'R2 云壁纸' },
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
              v-if="downloadableWallpaperUrl"
              type="button"
              class="ui-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
              title="在新标签页打开原图下载"
              @click="downloadCurrentWallpaper"
            >
              <Download class="h-3.5 w-3.5" />
              下载壁纸
            </button>
            <button
              type="button"
              aria-label="关闭壁纸库"
              class="ui-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
              @click="ui.showWallpaperModal = false"
            >
              <X class="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-6">
          <!-- 必应每日壁纸 -->
          <div v-if="activeTab === 'bing'" class="space-y-4">
            <div class="ui-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
              <div>
                <div class="ui-text font-medium">每日自动跟随必应官方高清壁纸</div>
                <div class="ui-text-muted mt-0.5">由 Cloudflare Cron 每日缓存到 KV，秒速加载</div>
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

          <!-- R2 云壁纸 -->
          <div v-else-if="activeTab === 'r2'" class="space-y-4">
            <div v-if="!auth.canEdit" class="ui-surface ui-text-secondary rounded-2xl p-6 text-center text-xs">
              解锁编辑权限后，可将高清本地图片上传至你的 Cloudflare R2 存储桶作为永久个人壁纸。
            </div>

            <template v-else>
              <label
                class="ui-surface ui-text-secondary flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-dashed py-5 text-xs font-medium transition hover:opacity-90"
              >
                <Loader2 v-if="uploading" class="h-4 w-4 animate-spin" />
                <Upload v-else class="h-4 w-4" />
                点击上传自定义壁纸到 R2（支持 JPG/PNG/WebP，最大 8MB）
                <input type="file" accept="image/*" class="hidden" @change="onUploadWallpaper" />
              </label>

              <div v-if="loadingR2" class="flex justify-center py-8">
                <Loader2 class="h-5 w-5 animate-spin" style="color: var(--accent-color)" />
              </div>

              <div v-else-if="r2Assets.length === 0" class="ui-text-muted py-8 text-center text-xs">
                还没有上传过 R2 壁纸
              </div>

              <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div
                  v-for="asset in r2Assets"
                  :key="asset.id"
                  class="ui-border group relative aspect-video overflow-hidden rounded-2xl border"
                >
                  <img
                    :src="asset.url"
                    :alt="asset.filename || '自定义壁纸'"
                    class="h-full w-full cursor-pointer object-cover transition group-hover:scale-105"
                    @click="applyWallpaper('r2', asset.url)"
                  />
                  <button
                    type="button"
                    aria-label="删除壁纸"
                    class="absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-rose-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500 hover:text-white"
                    title="删除壁纸"
                    @click.stop="deleteR2Wallpaper(asset.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </template>
          </div>

          <!-- 在线图片 URL -->
          <div v-else class="space-y-4">
            <label class="ui-text-secondary block text-xs">输入在线高清图片直链 URL</label>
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
