<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Compass, Loader2, Plus, Sparkles, Upload, Wand2, X } from 'lucide-vue-next'
import { ICON_BG_PALETTE, SITE_CATALOG, type CatalogSite } from '@shared/presets'
import type { GridSize, LinkItem } from '@shared/schema'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { api } from '@/utils/api'

const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeTab = ref<'catalog' | 'custom'>('catalog')
const targetGroupId = ref(ui.activeGroupId)
const catalogCategory = ref('全部')
const catalogQuery = ref('')
const fetchingMeta = ref(false)
const uploadingIcon = ref(false)

const form = reactive({
  title: '',
  url: '',
  description: '',
  size: '1x1' as GridSize,
  iconMode: 'favicon' as 'favicon' | 'text' | 'upload',
  iconSrc: '',
  iconText: '',
  bgColor: '#4f46e5',
  textColor: '#ffffff',
})

const isEditMode = computed(() => ui.addModalMode === 'edit' && Boolean(ui.editingLink?.link.id))
const targetFolderId = computed(() => ui.editingLink?.folderId)

const categories = computed(() => {
  const set = new Set<string>(['全部'])
  for (const s of SITE_CATALOG) set.add(s.category)
  return Array.from(set)
})

const filteredCatalog = computed(() => {
  const q = catalogQuery.value.trim().toLowerCase()
  return SITE_CATALOG.filter((site) => {
    if (catalogCategory.value !== '全部' && site.category !== catalogCategory.value) return false
    if (!q) return true
    return (
      site.title.toLowerCase().includes(q) ||
      site.description.toLowerCase().includes(q) ||
      site.url.toLowerCase().includes(q)
    )
  })
})

function resetForm() {
  form.title = ''
  form.url = ''
  form.description = ''
  form.size = '1x1'
  form.iconMode = 'favicon'
  form.iconSrc = ''
  form.iconText = ''
  form.bgColor = ICON_BG_PALETTE[Math.floor(Math.random() * ICON_BG_PALETTE.length)]
  form.textColor = '#ffffff'
}

watch(
  () => ui.showAddModal,
  (open) => {
    if (!open) return
    targetGroupId.value = ui.editingLink?.groupId || ui.activeGroupId
    if (ui.addModalMode === 'edit' && ui.editingLink?.link.id) {
      const link = ui.editingLink.link
      activeTab.value = 'custom'
      form.title = link.title
      form.url = link.url
      form.description = link.description || ''
      form.size = link.size
      form.iconMode = link.icon.mode
      form.iconSrc = link.icon.src || ''
      form.iconText = link.icon.text || ''
      form.bgColor = link.icon.bgColor || '#4f46e5'
      form.textColor = link.icon.textColor || '#ffffff'
    } else {
      activeTab.value = ui.addModalMode === 'custom' ? 'custom' : 'catalog'
      resetForm()
    }
  },
)

function normalizeUrl(raw: string): string {
  const clean = raw.trim()
  if (!clean) return ''
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
}

async function fetchMeta() {
  const normalized = normalizeUrl(form.url)
  if (!normalized) {
    ui.notify('请先输入网址', 'info')
    return
  }
  form.url = normalized
  fetchingMeta.value = true
  try {
    const meta = await api.fetchSiteMeta(normalized)
    if (!form.title.trim()) form.title = meta.title.slice(0, 40)
    if (!form.description.trim() && meta.description) form.description = meta.description.slice(0, 80)
    if (meta.favicon) {
      form.iconMode = 'favicon'
      form.iconSrc = meta.favicon
    }
    ui.notify('已自动识别网站信息', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '自动识别失败，可手动填写', 'error')
  } finally {
    fetchingMeta.value = false
  }
}

async function onUploadIcon(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploadingIcon.value = true
  try {
    const { asset } = await api.uploadMedia(file, 'icon')
    form.iconMode = 'upload'
    form.iconSrc = asset.url
    ui.notify('自定义图标已上传至 R2', 'success')
  } catch (err) {
    ui.notify(err instanceof Error ? err.message : '图标上传失败', 'error')
  } finally {
    uploadingIcon.value = false
    ;(e.target as HTMLInputElement).value = ''
  }
}

function getCatalogFavicon(url: string): string | undefined {
  try {
    return `${new URL(url).origin}/favicon.ico`
  } catch {
    return undefined
  }
}

function quickAddCatalogSite(site: CatalogSite) {
  const faviconSrc = getCatalogFavicon(site.url)
  workspace.addLink(
    targetGroupId.value,
    {
      title: site.title,
      url: site.url,
      description: site.description,
      size: '1x1',
      icon: {
        mode: 'favicon',
        src: faviconSrc,
        text: site.shortText,
        bgColor: site.bgColor,
        textColor: '#ffffff',
      },
    },
    targetFolderId.value,
  )
  ui.notify(`已添加「${site.title}」`, 'success', 1500)
}

function saveCustom(continueAdding = false) {
  const normalizedUrl = normalizeUrl(form.url)
  if (!normalizedUrl) {
    ui.notify('请输入有效网址', 'error')
    return
  }

  let finalTitle = form.title.trim()
  let fallbackFavicon = ''
  try {
    const u = new URL(normalizedUrl)
    if (!finalTitle) finalTitle = u.hostname.replace(/^www\./, '')
    fallbackFavicon = `${u.origin}/favicon.ico`
  } catch {
    ui.notify('网址格式不正确', 'error')
    return
  }

  const iconPayload = {
    mode: form.iconMode,
    src: form.iconMode === 'text' ? undefined : form.iconSrc.trim() || fallbackFavicon,
    text: form.iconText.trim() || finalTitle.slice(0, 2),
    bgColor: form.bgColor,
    textColor: form.textColor,
  }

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

  workspace.addLink(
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
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      @click.self="ui.showAddModal = false"
    >
      <div class="glass-panel flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl text-white shadow-2xl">
        <!-- 头部 -->
        <div class="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div class="flex items-center gap-3">
            <h2 class="text-base font-semibold">
              {{ isEditMode ? '编辑网址图标' : '添加网址导航' }}
            </h2>
            <select
              v-if="!isEditMode && !targetFolderId"
              v-model="targetGroupId"
              class="rounded-xl border border-white/15 bg-slate-900/70 px-2.5 py-1 text-xs text-white outline-none"
            >
              <option v-for="g in workspace.groups" :key="g.id" :value="g.id">
                添加到：{{ g.name }}
              </option>
            </select>
          </div>
          <button
            type="button"
            aria-label="关闭添加网址弹窗"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            @click="ui.showAddModal = false"
          >
            <X class="h-4.5 w-4.5" />
          </button>
        </div>

        <!-- 主体 -->
        <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
          <!-- 左侧模式切换 -->
          <div
            v-if="!isEditMode"
            class="flex shrink-0 gap-1 border-b border-white/10 p-3 sm:w-40 sm:flex-col sm:border-r sm:border-b-0"
          >
            <button
              type="button"
              class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition"
              :class="activeTab === 'catalog' ? 'bg-indigo-500 text-white' : 'text-white/75 hover:bg-white/10'"
              @click="activeTab = 'catalog'"
            >
              <Compass class="h-4 w-4" />
              精选网址库
            </button>
            <button
              type="button"
              class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition"
              :class="activeTab === 'custom' ? 'bg-indigo-500 text-white' : 'text-white/75 hover:bg-white/10'"
              @click="activeTab = 'custom'"
            >
              <Sparkles class="h-4 w-4" />
              自定义网址
            </button>
          </div>

          <!-- 右侧内容 -->
          <div class="min-h-0 flex-1 overflow-y-auto p-5">
            <!-- 精选网址库 -->
            <div v-if="activeTab === 'catalog' && !isEditMode" class="space-y-4">
              <div class="flex flex-wrap items-center gap-2">
                <input
                  v-model="catalogQuery"
                  type="text"
                  placeholder="搜索精选站点名称或网址..."
                  class="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs text-white placeholder-white/50 outline-none focus:border-indigo-400"
                />
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="cat in categories"
                    :key="cat"
                    type="button"
                    class="rounded-lg px-2.5 py-1.5 text-xs transition"
                    :class="
                      catalogCategory === cat
                        ? 'bg-white/22 font-medium text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/12'
                    "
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
                  class="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/6 p-3 transition hover:border-white/25 hover:bg-white/10"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <SiteIcon
                      :icon="{
                        mode: 'favicon',
                        src: getCatalogFavicon(site.url),
                        text: site.shortText,
                        bgColor: site.bgColor,
                        textColor: '#ffffff',
                      }"
                      :title="site.title"
                      :size-px="40"
                      :radius-px="12"
                    />
                    <div class="min-w-0">
                      <div class="truncate text-sm font-medium text-white">{{ site.title }}</div>
                      <div class="truncate text-xs text-white/60">{{ site.description }}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-500/85 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-400"
                    @click="quickAddCatalogSite(site)"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    添加
                  </button>
                </div>
              </div>
            </div>

            <!-- 自定义 / 编辑网址表单 -->
            <div v-else class="space-y-4">
              <!-- URL 与自动抓取 -->
              <div>
                <label class="mb-1.5 block text-xs text-white/75">网站地址 (URL)</label>
                <div class="flex gap-2">
                  <input
                    v-model="form.url"
                    type="text"
                    placeholder="例如 https://github.com"
                    class="flex-1 rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm text-white placeholder-white/45 outline-none focus:border-indigo-400"
                    @keydown.enter.prevent="fetchMeta"
                  />
                  <button
                    type="button"
                    :disabled="fetchingMeta"
                    class="flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-60"
                    @click="fetchMeta"
                  >
                    <Loader2 v-if="fetchingMeta" class="h-3.5 w-3.5 animate-spin" />
                    <Wand2 v-else class="h-3.5 w-3.5" />
                    自动获取
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1.5 block text-xs text-white/75">名称</label>
                  <input
                    v-model="form.title"
                    type="text"
                    placeholder="站点显示名称"
                    class="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm text-white placeholder-white/45 outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label class="mb-1.5 block text-xs text-white/75">备注（2×1 / 2×2 卡片及搜索展示）</label>
                  <input
                    v-model="form.description"
                    type="text"
                    placeholder="可选简短说明"
                    class="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm text-white placeholder-white/45 outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <!-- 图标样式与实时预览 -->
              <div class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 sm:flex-row sm:items-center">
                <div class="flex flex-col items-center gap-2 sm:w-28">
                  <SiteIcon
                    :icon="{
                      mode: form.iconMode,
                      src: form.iconSrc,
                      text: form.iconText || form.title.slice(0, 2),
                      bgColor: form.bgColor,
                      textColor: form.textColor,
                    }"
                    :title="form.title || '预览'"
                    :size-px="64"
                    :radius-px="18"
                  />
                  <span class="text-[11px] text-white/60">图标预览</span>
                </div>

                <div class="flex-1 space-y-3">
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      class="rounded-lg px-2.5 py-1 text-xs transition"
                      :class="form.iconMode === 'favicon' ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75'"
                      @click="form.iconMode = 'favicon'"
                    >
                      网站图标
                    </button>
                    <button
                      type="button"
                      class="rounded-lg px-2.5 py-1 text-xs transition"
                      :class="form.iconMode === 'text' ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75'"
                      @click="form.iconMode = 'text'"
                    >
                      纯色文字
                    </button>
                    <label class="flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white/85 hover:bg-white/20">
                      <Loader2 v-if="uploadingIcon" class="h-3.5 w-3.5 animate-spin" />
                      <Upload v-else class="h-3.5 w-3.5" />
                      上传到 R2
                      <input type="file" accept="image/*" class="hidden" @change="onUploadIcon" />
                    </label>
                  </div>

                  <div v-if="form.iconMode !== 'text'">
                    <input
                      v-model="form.iconSrc"
                      type="text"
                      placeholder="图标图片 URL（留空自动尝试网站 favicon.ico）"
                      class="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs text-white placeholder-white/45 outline-none"
                    />
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <input
                      v-model="form.iconText"
                      type="text"
                      maxlength="4"
                      placeholder="文字缩写(兜底)"
                      class="w-28 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1 text-xs text-white placeholder-white/45 outline-none"
                    />
                    <div class="flex flex-wrap items-center gap-1.5">
                      <button
                        v-for="color in ICON_BG_PALETTE"
                        :key="color"
                        type="button"
                        class="h-5 w-5 rounded-full transition hover:scale-110"
                        :class="form.bgColor === color ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''"
                        :style="{ backgroundColor: color }"
                        @click="form.bgColor = color"
                      />
                      <input
                        v-model="form.bgColor"
                        type="color"
                        class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                        title="自定义颜色"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <!-- 规格选择 -->
              <div v-if="!targetFolderId" class="flex items-center gap-2">
                <span class="text-xs text-white/75">卡片规格：</span>
                <button
                  v-for="size in (['1x1', '2x1', '2x2'] as GridSize[])"
                  :key="size"
                  type="button"
                  class="rounded-xl px-3 py-1 text-xs transition"
                  :class="form.size === size ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/75 hover:bg-white/15'"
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
                  class="rounded-xl border border-white/20 bg-white/8 px-4 py-2 text-xs font-medium text-white transition hover:bg-white/15"
                  @click="saveCustom(true)"
                >
                  保存并继续
                </button>
                <button
                  type="button"
                  class="rounded-xl bg-indigo-500 px-5 py-2 text-xs font-medium text-white transition hover:bg-indigo-400"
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
