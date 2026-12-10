<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Blocks, Compass, Loader2, Plus, RefreshCw, Sparkles, Upload, Wand2 } from 'lucide-vue-next'
import { findBrandByUrl } from '@shared/brands'
import { getBuiltinShortcut, isBuiltinShortcutUrl } from '@shared/builtinLinks'
import { buildIconProxyUrl, normalizeSiteOrigin } from '@shared/icon'
import { ICON_BG_PALETTE, SITE_CATALOG, type CatalogSite } from '@shared/presets'
import type { GridSize, LinkIconConfig, LinkItem } from '@shared/schema'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import SelectMenu from '@/components/common/SelectMenu.vue'
import WidgetStorePanel from '@/components/modals/WidgetStorePanel.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'
import { isBrowserInternalUrl, isExtensionRuntime } from '@/utils/extension'
import { clearIconStatus } from '@/utils/iconCache'
import { compressIconFileToDataUrl } from '@/utils/localMedia'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeTab = ref<'widgets' | 'catalog' | 'custom'>('widgets')
const targetGroupId = ref(ui.activeGroupId)
const catalogCategory = ref('全部')
const catalogQuery = ref('')
const fetchingMeta = ref(false)
const uploadingIcon = ref(false)
const lastAutoFetchedOrigin = ref('')
const userPickedMode = ref(false)
const userPickedColor = ref(false)

const groupSelectOptions = computed(() =>
  workspace.groups.map((group) => ({ value: group.id, label: `添加到：${group.name}` })),
)

let urlDebounceTimer: number | null = null
let fetchRequestSeq = 0

type SelectedSource = 'current' | 'text' | 'favicon' | 'upload'

const form = reactive({
  title: '',
  url: '',
  description: '',
  size: '1x1' as GridSize,
  selected: 'favicon' as SelectedSource,
  currentSrc: '',
  currentMode: 'favicon' as 'favicon' | 'upload',
  fetchedFavicon: '',
  uploadedSrc: '',
  iconText: '',
  bgColor: '#ffffff',
})

const isEditMode = computed(() => ui.addModalMode === 'edit' && Boolean(ui.editingLink?.link.id))
const targetFolderId = computed(() => ui.editingLink?.folderId)
const hasCurrentCard = computed(() => isEditMode.value && Boolean(form.currentSrc))
const isTextSelected = computed(() => form.selected === 'text')

const categories = computed(() => {
  const set = new Set<string>(['全部'])
  for (const s of SITE_CATALOG) set.add(s.category)
  return Array.from(set)
})

const filteredCatalog = computed(() => {
  const q = catalogQuery.value.trim().toLowerCase()
  return SITE_CATALOG.filter((site) => {
    const builtin = getBuiltinShortcut(site.url)
    if (targetFolderId.value && builtin && !builtin.allowInFolder) return false
    if (catalogCategory.value !== '全部' && site.category !== catalogCategory.value) return false
    if (!q) return true
    return (
      site.title.toLowerCase().includes(q) ||
      site.description.toLowerCase().includes(q) ||
      site.url.toLowerCase().includes(q)
    )
  })
})

const normalizedFormUrl = computed(() => normalizeUrl(form.url))

const showOnlineCard = computed(() => {
  return Boolean(form.fetchedFavicon) && form.fetchedFavicon !== form.currentSrc
})

function pickRandomColor(): string {
  return ICON_BG_PALETTE[Math.floor(Math.random() * ICON_BG_PALETTE.length)]
}

function isNeutralBg(color: string): boolean {
  const c = color.trim().toLowerCase()
  return !c || c === 'transparent' || c === '#fff' || c === '#ffffff'
}

function clearDebounce() {
  if (urlDebounceTimer !== null) {
    window.clearTimeout(urlDebounceTimer)
    urlDebounceTimer = null
  }
}

function resetForm() {
  clearDebounce()
  fetchRequestSeq++
  lastAutoFetchedOrigin.value = ''
  userPickedMode.value = false
  userPickedColor.value = false
  form.title = ''
  form.url = ''
  form.description = ''
  form.size = '1x1'
  form.selected = 'text'
  form.currentSrc = ''
  form.currentMode = 'favicon'
  form.fetchedFavicon = ''
  form.uploadedSrc = ''
  form.iconText = ''
  form.bgColor = pickRandomColor()
}

watch(
  () => ui.showAddModal,
  (open) => {
    if (!open) {
      clearDebounce()
      return
    }
    targetGroupId.value = ui.editingLink?.groupId || ui.activeGroupId
    if (ui.addModalMode === 'edit' && ui.editingLink?.link.id) {
      const link = ui.editingLink.link
      activeTab.value = 'custom'
      lastAutoFetchedOrigin.value = normalizeSiteOrigin(link.url) || ''
      userPickedMode.value = true
      userPickedColor.value = true
      form.title = link.title
      form.url = link.url
      form.description = link.description || ''
      form.size = link.size
      form.iconText = link.icon.text || ''
      form.bgColor = link.icon.bgColor || (link.icon.mode === 'text' ? pickRandomColor() : '#ffffff')

      if (link.icon.mode === 'text' || !link.icon.src) {
        form.selected = 'text'
        form.currentSrc = ''
        form.currentMode = 'favicon'
        form.fetchedFavicon = ''
        form.uploadedSrc = ''
      } else {
        form.selected = 'current'
        form.currentSrc = link.icon.src
        form.currentMode = link.icon.mode
        form.fetchedFavicon = ''
        form.uploadedSrc = ''
      }
    } else {
      if (ui.editingLink?.folderId) {
        activeTab.value = ui.addModalMode === 'catalog' ? 'catalog' : 'custom'
      } else {
        activeTab.value =
          ui.addModalMode === 'catalog'
            ? 'catalog'
            : ui.addModalMode === 'custom'
              ? 'custom'
              : 'widgets'
      }
      resetForm()
    }
  },
)

// 对齐 go.itab.link：输入网址 550ms 防抖自动获取网站名称与托管图标
watch(
  () => form.url,
  (val) => {
    clearDebounce()
    if (!ui.showAddModal || isEditMode.value) return
    const trimmed = val.trim()
    if (trimmed.length < 4 || !trimmed.includes('.')) return

    const origin = normalizeSiteOrigin(trimmed)
    if (!origin || origin === lastAutoFetchedOrigin.value) return

    urlDebounceTimer = window.setTimeout(() => {
      void fetchMeta({ silent: true, refresh: false })
    }, 550)
  },
)

onBeforeUnmount(() => {
  clearDebounce()
})

function normalizeUrl(raw: string): string {
  const clean = raw.trim()
  if (!clean) return ''
  if (/^itab:\/\//i.test(clean)) return clean
  if (isExtensionRuntime() && isBrowserInternalUrl(clean)) return clean
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
}

function getCatalogFavicon(url: string): string | undefined {
  if (isBuiltinShortcutUrl(url)) return undefined
  return buildIconProxyUrl(url) || undefined
}

function getRecommendedBgColor(url: string): string {
  return getBuiltinShortcut(url)?.bgColor || findBrandByUrl(url)?.bgColor || '#ffffff'
}

async function fetchMeta(options?: { silent?: boolean; refresh?: boolean }) {
  const silent = options?.silent ?? false
  const refresh = options?.refresh ?? false
  const normalized = normalizeUrl(form.url)
  const origin = normalizeSiteOrigin(normalized)

  if (!normalized || !origin) {
    if (!silent) ui.notify('请先输入有效的网址', 'info')
    return
  }

  if (!silent) {
    form.url = normalized
  }

  const seq = ++fetchRequestSeq
  lastAutoFetchedOrigin.value = origin
  fetchingMeta.value = true

  try {
    const meta = await api.fetchSiteMeta(normalized, refresh)
    if (seq !== fetchRequestSeq) return

    if (!form.title.trim() || (!silent && form.title.trim() === new URL(normalized).hostname.replace(/^www\./, ''))) {
      form.title = meta.title.slice(0, 40)
    }
    if (!form.description.trim() && meta.description) form.description = meta.description.slice(0, 80)

    if (meta.favicon) {
      clearIconStatus(meta.favicon)
      form.fetchedFavicon = meta.favicon
      if (!silent || !userPickedMode.value) {
        form.selected = 'favicon'
        if (!silent || !userPickedColor.value) {
          form.bgColor = meta.bgColor || getRecommendedBgColor(normalized)
        }
      }
      if (!silent) ui.notify('已获取网站信息与图标', 'success')
    } else {
      form.fetchedFavicon = ''
      if (!silent || !userPickedMode.value) {
        if (!hasCurrentCard.value) {
          form.selected = 'text'
          if (!userPickedColor.value && isNeutralBg(form.bgColor)) {
            form.bgColor = pickRandomColor()
          }
        }
      }
      if (!silent) ui.notify('未检测到可用网站图标，已保留文字图标', 'info')
    }
  } catch (err) {
    if (seq !== fetchRequestSeq) return
    if (!silent) {
      ui.notify(err instanceof Error ? err.message : '获取失败，可手动填写', 'error')
    }
  } finally {
    if (seq === fetchRequestSeq) {
      fetchingMeta.value = false
    }
  }
}

async function uploadIconFile(file: File) {
  uploadingIcon.value = true
  try {
    const dataUrl = await compressIconFileToDataUrl(file, 128)
    clearIconStatus(dataUrl)
    userPickedMode.value = true
    form.uploadedSrc = dataUrl
    form.selected = 'upload'
    if (!userPickedColor.value) {
      form.bgColor = 'transparent'
    }
    ui.notify('自定义图标已压缩并保存到本地（可随备份迁移）', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '图标处理失败', 'error')
  } finally {
    uploadingIcon.value = false
  }
}

async function onUploadIcon(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  await uploadIconFile(file)
  input.value = ''
}

// 支持剪贴板直接粘贴图片上传图标（对齐 go.itab.link）
function onModalPaste(e: ClipboardEvent) {
  if (!ui.showAddModal || activeTab.value !== 'custom') return
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of Array.from(items)) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        e.preventDefault()
        void uploadIconFile(file)
        return
      }
    }
  }
}

function selectCard(target: SelectedSource) {
  userPickedMode.value = true
  form.selected = target
  if (!userPickedColor.value) {
    if (target === 'text' && isNeutralBg(form.bgColor)) {
      form.bgColor = pickRandomColor()
    } else if (target === 'favicon') {
      form.bgColor = getRecommendedBgColor(normalizedFormUrl.value)
    } else if (target === 'upload') {
      form.bgColor = 'transparent'
    }
  }
}

function pickColor(color: string) {
  userPickedColor.value = true
  form.bgColor = color
}

function quickAddCatalogSite(site: CatalogSite) {
  const isBuiltin = isBuiltinShortcutUrl(site.url)
  const faviconSrc = getCatalogFavicon(site.url)
  const added = workspace.addLink(
    targetGroupId.value,
    {
      title: site.title,
      url: site.url,
      description: site.description,
      size: '1x1',
      icon: {
        mode: 'favicon',
        src: isBuiltin ? undefined : faviconSrc,
        text: site.shortText,
        bgColor: getRecommendedBgColor(site.url),
        textColor: '#ffffff',
      },
    },
    targetFolderId.value,
  )
  if (added) {
    ui.notify(`已添加「${site.title}」`, 'success', 1500)
  }
}

function buildSavedIcon(normalizedUrl: string, finalTitle: string): LinkIconConfig {
  const fallbackText = form.iconText.trim() || finalTitle.slice(0, 2)

  if (form.selected === 'current' && form.currentSrc) {
    return {
      mode: form.currentMode,
      src: form.currentSrc,
      text: fallbackText,
      bgColor: form.bgColor,
      textColor: '#ffffff',
    }
  }

  if (form.selected === 'upload' && form.uploadedSrc) {
    return {
      mode: 'upload',
      src: form.uploadedSrc,
      text: fallbackText,
      bgColor: form.bgColor,
      textColor: '#ffffff',
    }
  }

  if (form.selected === 'favicon') {
    const src = form.fetchedFavicon || buildIconProxyUrl(normalizedUrl)
    if (src) {
      return {
        mode: 'favicon',
        src,
        text: fallbackText,
        bgColor: form.bgColor,
        textColor: '#ffffff',
      }
    }
  }

  // 用户在新建时直接输完网址就立刻点保存（尚未等自动抓取返回且未主动选纯文字）时，默认走托管网站图标
  if (!isEditMode.value && !userPickedMode.value && !form.fetchedFavicon) {
    const proxySrc = buildIconProxyUrl(normalizedUrl)
    if (proxySrc) {
      return {
        mode: 'favicon',
        src: proxySrc,
        text: fallbackText,
        bgColor: userPickedColor.value ? form.bgColor : getRecommendedBgColor(normalizedUrl),
        textColor: '#ffffff',
      }
    }
  }

  return {
    mode: 'text',
    src: undefined,
    text: fallbackText,
    bgColor: form.bgColor,
    textColor: '#ffffff',
  }
}

function saveCustom(continueAdding = false) {
  const normalizedUrl = normalizeUrl(form.url)
  if (!normalizedUrl) {
    ui.notify('请输入有效网址', 'error')
    return
  }

  let finalTitle = form.title.trim()
  try {
    const u = new URL(normalizedUrl)
    if (!finalTitle) finalTitle = getBuiltinShortcut(normalizedUrl)?.title || u.hostname.replace(/^www\./, '')
  } catch {
    ui.notify('网址格式不正确', 'error')
    return
  }

  const iconPayload = buildSavedIcon(normalizedUrl, finalTitle)

  if (isEditMode.value && ui.editingLink) {
    const updated: LinkItem = {
      ...ui.editingLink.link,
      title: finalTitle,
      url: normalizedUrl,
      description: form.description.trim() || undefined,
      size: form.size,
      icon: iconPayload,
    }
    workspace.updateLink(ui.editingLink.groupId, updated.id, updated, ui.editingLink.folderId)
    ui.notify('已保存修改', 'success')
    ui.showAddModal = false
    return
  }

  const added = workspace.addLink(
    targetGroupId.value,
    {
      title: finalTitle,
      url: normalizedUrl,
      description: form.description.trim() || undefined,
      size: targetFolderId.value ? '1x1' : form.size,
      icon: iconPayload,
    },
    targetFolderId.value,
  )
  if (!added) return
  ui.notify(`已添加「${finalTitle}」`, 'success')

  if (continueAdding) {
    resetForm()
  } else {
    ui.showAddModal = false
  }
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showAddModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/22 p-4 backdrop-blur-md"
      @click.self="ui.showAddModal = false"
      @paste="onModalPaste"
    >
      <div
        class="glass-modal-frosted flex w-full max-w-4xl flex-col overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
        :class="isEditMode ? 'max-h-[86vh]' : 'h-[min(640px,84vh)]'"
      >
        <!-- 头部 -->
        <div class="ui-border flex items-center justify-between border-b px-6 py-4">
          <div class="flex items-center gap-3">
            <h2 class="ui-text text-base font-semibold">
              {{ isEditMode ? '编辑图标' : targetFolderId ? '添加网址到文件夹' : '添加图标与小组件' }}
            </h2>
            <SelectMenu
              v-if="!isEditMode && !targetFolderId"
              v-model="targetGroupId"
              :options="groupSelectOptions"
              placeholder="添加到：当前分组"
              class="min-w-[132px]"
            />
          </div>
          <span class="ui-text-muted hidden text-[11px] sm:inline">支持直接粘贴图片上传 · ESC 关闭</span>
        </div>

        <!-- 主体 -->
        <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div
            v-if="!isEditMode"
            class="ui-border flex shrink-0 gap-1 border-b p-3 sm:w-40 sm:flex-col sm:border-r sm:border-b-0"
          >
            <button
              v-if="!targetFolderId"
              type="button"
              class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition"
              :class="activeTab === 'widgets' ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
              @click="activeTab = 'widgets'"
            >
              <Blocks class="h-4 w-4" />
              小组件
            </button>
            <button
              type="button"
              class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition"
              :class="activeTab === 'catalog' ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
              @click="activeTab = 'catalog'"
            >
              <Compass class="h-4 w-4" />
              网址导航
            </button>
            <button
              type="button"
              class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition"
              :class="activeTab === 'custom' ? 'ui-btn-accent' : 'ui-btn-secondary bg-transparent'"
              @click="activeTab = 'custom'"
            >
              <Sparkles class="h-4 w-4" />
              自定义图标
            </button>
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto p-5">
            <!-- 小组件商店 -->
            <WidgetStorePanel
              v-if="activeTab === 'widgets' && !isEditMode && !targetFolderId"
              :target-group-id="targetGroupId"
            />

            <!-- 常用精选 -->
            <div v-else-if="activeTab === 'catalog' && !isEditMode" class="space-y-4">
              <div class="flex flex-wrap items-center gap-2">
                <input
                  v-model="catalogQuery"
                  type="text"
                  placeholder="筛选站点..."
                  class="ui-input min-w-[180px] flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="cat in categories"
                    :key="cat"
                    type="button"
                    class="rounded-lg px-2.5 py-1.5 text-xs transition"
                    :class="catalogCategory === cat ? 'ui-btn-accent font-medium' : 'ui-btn-secondary'"
                    @click="catalogCategory = cat"
                  >
                    {{ cat }}
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div
                  v-for="site in filteredCatalog"
                  :key="site.url"
                  class="ui-surface flex items-center justify-between gap-3 rounded-2xl p-3 transition"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <SiteIcon
                      :icon="{
                        mode: 'favicon',
                        src: getCatalogFavicon(site.url),
                        text: site.shortText,
                        bgColor: getRecommendedBgColor(site.url),
                        textColor: '#ffffff',
                      }"
                      :title="site.title"
                      :url="site.url"
                      :size-px="40"
                      :radius-px="12"
                    />
                    <div class="min-w-0">
                      <div class="ui-text truncate text-sm font-medium">{{ site.title }}</div>
                      <div class="ui-text-muted truncate text-xs">{{ site.description }}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="ui-btn-accent flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium"
                    @click="quickAddCatalogSite(site)"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    添加
                  </button>
                </div>
              </div>
            </div>

            <!-- 自定义 / 编辑图标表单（对齐 go.itab.link 极简双卡片布局） -->
            <div v-else class="space-y-4">
              <!-- 卡片一：网址与名称 -->
              <div class="ui-surface space-y-3 rounded-2xl p-4">
                <div>
                  <div class="mb-1.5 flex items-center justify-between">
                    <label class="ui-text-secondary text-xs">网址</label>
                    <span v-if="fetchingMeta" class="ui-text-muted flex items-center gap-1 text-[11px]">
                      <Loader2 class="h-3 w-3 animate-spin" />
                      正在自动获取网站信息...
                    </span>
                  </div>
                  <div class="flex gap-2">
                    <input
                      v-model="form.url"
                      type="text"
                      placeholder="https://"
                      class="ui-input flex-1 rounded-xl px-3 py-2 text-sm"
                      @keydown.enter.prevent="fetchMeta({ silent: false, refresh: true })"
                    />
                    <button
                      type="button"
                      :disabled="fetchingMeta"
                      class="ui-btn-accent flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                      @click="fetchMeta({ silent: false, refresh: true })"
                    >
                      <Loader2 v-if="fetchingMeta" class="h-3.5 w-3.5 animate-spin" />
                      <RefreshCw v-else-if="isEditMode" class="h-3.5 w-3.5" />
                      <Wand2 v-else class="h-3.5 w-3.5" />
                      获取图标
                    </button>
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label class="ui-text-secondary mb-1.5 block text-xs">名称</label>
                    <input
                      v-model="form.title"
                      type="text"
                      placeholder="网站名称"
                      class="ui-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label class="ui-text-secondary mb-1.5 block text-xs">备注（可选）</label>
                    <input
                      v-model="form.description"
                      type="text"
                      placeholder="2×1 / 2×2 卡片及搜索展示"
                      class="ui-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <!-- 卡片二：所见即所得图标选择 + 图标文字 + 图标颜色 -->
              <div class="ui-surface space-y-4 rounded-2xl p-4">
                <!-- 横向图标预览选择（直接所见即所得） -->
                <div class="flex flex-wrap items-start gap-3">
                  <!-- 当前图标（仅编辑已有图片图标时显示） -->
                  <button
                    v-if="hasCurrentCard"
                    type="button"
                    class="flex flex-col items-center gap-1.5"
                    @click="selectCard('current')"
                  >
                    <div
                      class="rounded-[18px] border-2 p-0.5 transition"
                      :class="
                        form.selected === 'current'
                          ? 'border-[var(--accent-color)] shadow-sm'
                          : 'border-transparent hover:border-white/25'
                      "
                    >
                      <SiteIcon
                        :icon="{
                          mode: form.currentMode,
                          src: form.currentSrc,
                          text: form.iconText || form.title.slice(0, 2),
                          bgColor: form.bgColor,
                        }"
                        :title="form.title || '当前图标'"
                        :url="normalizedFormUrl || undefined"
                        :size-px="60"
                        :radius-px="16"
                      />
                    </div>
                    <span class="ui-text-secondary text-[11px]">当前图标</span>
                  </button>

                  <!-- 文字图标（始终存在） -->
                  <button
                    type="button"
                    class="flex flex-col items-center gap-1.5"
                    @click="selectCard('text')"
                  >
                    <div
                      class="rounded-[18px] border-2 p-0.5 transition"
                      :class="
                        form.selected === 'text'
                          ? 'border-[var(--accent-color)] shadow-sm'
                          : 'border-transparent hover:border-white/25'
                      "
                    >
                      <SiteIcon
                        :icon="{
                          mode: 'text',
                          text: form.iconText || form.title.slice(0, 2) || '字',
                          bgColor: form.bgColor,
                        }"
                        :title="form.title || '文字图标'"
                        :size-px="60"
                        :radius-px="16"
                      />
                    </div>
                    <span class="ui-text-secondary text-[11px]">文字图标</span>
                  </button>

                  <!-- 在线获取的网站图标（获取到时出现） -->
                  <button
                    v-if="showOnlineCard"
                    type="button"
                    class="flex flex-col items-center gap-1.5"
                    @click="selectCard('favicon')"
                  >
                    <div
                      class="rounded-[18px] border-2 p-0.5 transition"
                      :class="
                        form.selected === 'favicon'
                          ? 'border-[var(--accent-color)] shadow-sm'
                          : 'border-transparent hover:border-white/25'
                      "
                    >
                      <SiteIcon
                        :icon="{
                          mode: 'favicon',
                          src: form.fetchedFavicon,
                          text: form.iconText || form.title.slice(0, 2),
                          bgColor: form.bgColor,
                        }"
                        :title="form.title || '网站图标'"
                        :url="normalizedFormUrl || undefined"
                        :size-px="60"
                        :radius-px="16"
                      />
                    </div>
                    <span class="ui-text-secondary text-[11px]">网站图标</span>
                  </button>

                  <!-- 已上传的图标预览（上传后出现） -->
                  <button
                    v-if="form.uploadedSrc"
                    type="button"
                    class="flex flex-col items-center gap-1.5"
                    @click="selectCard('upload')"
                  >
                    <div
                      class="rounded-[18px] border-2 p-0.5 transition"
                      :class="
                        form.selected === 'upload'
                          ? 'border-[var(--accent-color)] shadow-sm'
                          : 'border-transparent hover:border-white/25'
                      "
                    >
                      <SiteIcon
                        :icon="{
                          mode: 'upload',
                          src: form.uploadedSrc,
                          bgColor: form.bgColor,
                        }"
                        :title="form.title || '上传图标'"
                        :size-px="60"
                        :radius-px="16"
                      />
                    </div>
                    <span class="ui-text-secondary text-[11px]">已上传</span>
                  </button>

                  <!-- 上传入口卡片 -->
                  <label class="flex cursor-pointer flex-col items-center gap-1.5">
                    <div
                      class="ui-btn-secondary flex h-[64px] w-[64px] items-center justify-center rounded-[18px] border-2 border-dashed border-white/25 transition hover:border-white/50"
                    >
                      <Loader2 v-if="uploadingIcon" class="h-5 w-5 animate-spin" />
                      <Upload v-else class="h-5 w-5" />
                    </div>
                    <span class="ui-text-secondary text-[11px]">上传</span>
                    <input type="file" accept="image/*" class="hidden" @change="onUploadIcon" />
                  </label>
                </div>

                <!-- 图标文字（仅选中文字图标时可编辑，对齐 go.itab.link） -->
                <div class="flex items-center gap-3">
                  <label class="ui-text-secondary w-16 shrink-0 text-xs">图标文字</label>
                  <input
                    v-model="form.iconText"
                    type="text"
                    maxlength="4"
                    :disabled="!isTextSelected"
                    placeholder="请输入图标文字"
                    class="ui-input w-44 rounded-xl px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                  />
                </div>

                <!-- 图标颜色（文字与图片共用一排背景色，含白色、透明与色板） -->
                <div class="flex items-center gap-3">
                  <label class="ui-text-secondary w-16 shrink-0 text-xs">图标颜色</label>
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      title="白色"
                      class="h-5 w-5 rounded-full border border-slate-300 bg-white transition hover:scale-110"
                      :class="form.bgColor === '#ffffff' ? 'ring-2 ring-[var(--accent-color)] ring-offset-1 ring-offset-transparent' : ''"
                      @click="pickColor('#ffffff')"
                    />
                    <button
                      type="button"
                      title="透明"
                      class="h-5 w-5 rounded-full border border-white/35 transition hover:scale-110"
                      :class="form.bgColor === 'transparent' ? 'ring-2 ring-[var(--accent-color)] ring-offset-1 ring-offset-transparent' : ''"
                      style="background: repeating-conic-gradient(#94a3b8 0% 25%, #e2e8f0 0% 50%) 50% / 8px 8px"
                      @click="pickColor('transparent')"
                    />
                    <button
                      v-for="color in ICON_BG_PALETTE"
                      :key="color"
                      type="button"
                      class="h-5 w-5 rounded-full transition hover:scale-110"
                      :class="form.bgColor === color ? 'ring-2 ring-current ring-offset-1 ring-offset-transparent' : ''"
                      :style="{ backgroundColor: color, color }"
                      @click="pickColor(color)"
                    />
                    <input
                      type="color"
                      :value="form.bgColor.startsWith('#') ? form.bgColor : '#4f46e5'"
                      class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      title="自定义颜色"
                      @input="pickColor(($event.target as HTMLInputElement).value)"
                    />
                  </div>
                </div>
              </div>

              <!-- 规格选择 -->
              <div v-if="!targetFolderId" class="flex flex-wrap items-center gap-2">
                <span class="ui-text-secondary text-xs">卡片规格：</span>
                <button
                  v-for="size in (['1x1', '2x1', '2x2'] as GridSize[])"
                  :key="size"
                  type="button"
                  class="rounded-xl px-3 py-1 text-xs transition"
                  :class="form.size === size ? 'ui-btn-accent' : 'ui-btn-secondary'"
                  @click="form.size = size"
                >
                  {{ size === '1x1' ? '1×1 经典图标' : size === '2x1' ? '2×1 横卡' : '2×2 大卡' }}
                </button>
              </div>

              <!-- 提交按钮 -->
              <div class="flex justify-end gap-2 pt-2">
                <button
                  v-if="!isEditMode"
                  type="button"
                  class="ui-btn-secondary rounded-xl px-4 py-2 text-xs font-medium"
                  @click="saveCustom(true)"
                >
                  保存并继续
                </button>
                <button
                  type="button"
                  class="ui-btn-accent rounded-xl px-5 py-2 text-xs font-medium"
                  @click="saveCustom(false)"
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
