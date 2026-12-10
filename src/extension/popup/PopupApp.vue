<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Check, ExternalLink, FolderPlus, Plus, Sparkles } from 'lucide-vue-next'
import { findBrandByUrl } from '@shared/brands'
import { isAddIconItem } from '@shared/builtinLinks'
import { buildIconProxyUrl } from '@shared/icon'
import { createDefaultWorkspace, ICON_BG_PALETTE } from '@shared/presets'
import { WorkspacePayloadSchema, type LinkItem, type NavGroup, type WorkspacePayload } from '@shared/schema'
import SiteIcon from '@/components/nav/SiteIcon.vue'
import SelectMenu from '@/components/common/SelectMenu.vue'
import { getCurrentActiveTab, isBrowserInternalUrl, openExtensionNewTab } from '@/utils/extension'

const STORAGE_KEY = 'itabs_workspace_cache_v1'
const REVISION_KEY = 'itabs_workspace_revision_v1'
const UPDATED_AT_KEY = 'itabs_workspace_updated_at_v1'

const workspace = ref<WorkspacePayload>(loadWorkspace())
const savedSuccess = ref(false)
const errorMessage = ref('')
const isNonWebPage = ref(false)

const form = reactive({
  title: '',
  url: '',
  groupId: '',
  bgColor: '#ffffff',
  iconMode: 'favicon' as 'favicon' | 'text',
  iconText: '',
})

const groupSelectOptions = computed(() =>
  workspace.value.groups.map((group) => ({ value: group.id, label: group.name })),
)

function loadWorkspace(): WorkspacePayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed = WorkspacePayloadSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : createDefaultWorkspace()
  } catch {
    return createDefaultWorkspace()
  }
}

function applyThemeFromWorkspace(payload: WorkspacePayload) {
  const theme = payload.settings.theme
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.style.setProperty('--accent-color', payload.settings.accentColor)
}

function pinAddIconToTail(group: NavGroup) {
  const tailItems = group.items.filter((item) => isAddIconItem(item))
  if (tailItems.length === 0) return
  for (let i = group.items.length - 1; i >= 0; i--) {
    if (isAddIconItem(group.items[i])) {
      group.items.splice(i, 1)
    }
  }
  group.items.push(...tailItems)
}

const normalizedUrl = computed(() => {
  const clean = form.url.trim()
  if (!clean) return ''
  if (/^https?:\/\//i.test(clean) || isBrowserInternalUrl(clean)) return clean
  return `https://${clean}`
})

const previewSrc = computed(() => {
  if (form.iconMode === 'text' || !normalizedUrl.value) return undefined
  return buildIconProxyUrl(normalizedUrl.value) || undefined
})

const existingGroupName = computed(() => {
  const target = normalizedUrl.value.replace(/\/+$/, '').toLowerCase()
  if (!target) return ''
  for (const g of workspace.value.groups) {
    for (const item of g.items) {
      if (item.type === 'link' && item.url.replace(/\/+$/, '').toLowerCase() === target) {
        return g.name
      }
      if (item.type === 'folder') {
        for (const child of item.children) {
          if (child.url.replace(/\/+$/, '').toLowerCase() === target) {
            return `${g.name} / ${item.title}`
          }
        }
      }
    }
  }
  return ''
})

function makeShortText(title: string): string {
  const clean = title.trim()
  if (!clean) return 'W'
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 2)
  return clean.slice(0, 3).toUpperCase()
}

function saveToWorkspace() {
  errorMessage.value = ''
  const targetUrl = normalizedUrl.value
  if (!targetUrl) {
    errorMessage.value = '请输入有效网址'
    return
  }

  let finalTitle = form.title.trim()
  try {
    const parsed = new URL(targetUrl)
    if (!finalTitle) finalTitle = parsed.hostname.replace(/^www\./, '') || targetUrl
  } catch {
    errorMessage.value = '网址格式不正确'
    return
  }

  // 重新读取最新本地数据，避免覆盖新标签页刚做出的修改
  const latest = loadWorkspace()
  const group = latest.groups.find((g) => g.id === form.groupId) || latest.groups[0]
  if (!group) return

  const useFavicon = form.iconMode === 'favicon' && /^https?:\/\//i.test(targetUrl)
  const newLink: LinkItem = {
    id: `link-${crypto.randomUUID().slice(0, 8)}`,
    type: 'link',
    title: finalTitle.slice(0, 80),
    url: targetUrl,
    size: '1x1',
    icon: {
      mode: useFavicon ? 'favicon' : 'text',
      src: useFavicon ? buildIconProxyUrl(targetUrl) || undefined : undefined,
      text: form.iconText.trim() || makeShortText(finalTitle),
      bgColor: form.bgColor || '#ffffff',
      textColor: '#ffffff',
    },
  }

  group.items.push(newLink)
  pinAddIconToTail(group)

  try {
    const nextRev = Number(localStorage.getItem(REVISION_KEY) || 1) + 1
    localStorage.setItem(STORAGE_KEY, JSON.stringify(latest))
    localStorage.setItem(REVISION_KEY, String(nextRev))
    localStorage.setItem(UPDATED_AT_KEY, String(Date.now()))
    workspace.value = latest
    savedSuccess.value = true
    window.setTimeout(() => {
      window.close()
    }, 900)
  } catch {
    errorMessage.value = '保存失败，浏览器本地存储空间不足'
  }
}

async function openNewTabAndClose() {
  await openExtensionNewTab()
  window.close()
}

onMounted(async () => {
  applyThemeFromWorkspace(workspace.value)
  form.groupId = workspace.value.groups[0]?.id || ''

  const tab = await getCurrentActiveTab()
  const tabUrl = tab?.url?.trim() || ''
  if (tabUrl && /^https?:\/\//i.test(tabUrl)) {
    form.url = tabUrl
    const brand = findBrandByUrl(tabUrl)
    form.title = (tab?.title?.trim() || brand?.name || new URL(tabUrl).hostname.replace(/^www\./, '')).slice(0, 60)
    form.bgColor = brand?.bgColor || '#ffffff'
    form.iconMode = 'favicon'
    form.iconText = makeShortText(form.title)
  } else {
    isNonWebPage.value = true
    form.bgColor = ICON_BG_PALETTE[1]
    form.iconMode = 'text'
  }
})
</script>

<template>
  <div class="glass-panel flex w-[360px] flex-col overflow-hidden p-4 text-xs">
    <!-- 顶部栏 -->
    <div class="ui-border mb-3.5 flex items-center justify-between border-b pb-3">
      <div class="flex items-center gap-2">
        <div
          class="flex h-7 w-7 items-center justify-center rounded-xl text-white shadow-sm"
          style="background: linear-gradient(135deg, #38bdf8 0%, #6366f1 55%, #a855f7 100%)"
        >
          <Sparkles class="h-3.5 w-3.5" />
        </div>
        <div>
          <div class="ui-text text-sm font-semibold leading-tight">收藏到 itabs</div>
          <div class="ui-text-muted text-[10px]">一键添加网页到你的起始页</div>
        </div>
      </div>

      <button
        type="button"
        class="ui-btn-secondary flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium"
        title="打开 itabs 新标签页"
        @click="openNewTabAndClose"
      >
        <ExternalLink class="h-3.5 w-3.5" />
        新标签页
      </button>
    </div>

    <!-- 保存成功反馈态 -->
    <div
      v-if="savedSuccess"
      class="flex flex-col items-center justify-center gap-2.5 py-10 text-center"
    >
      <div class="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
        <Check class="h-6 w-6" />
      </div>
      <div class="ui-text text-sm font-semibold">已添加到 itabs</div>
      <div class="ui-text-muted text-[11px]">所有已打开的新标签页会自动同步</div>
    </div>

    <!-- 快捷收藏表单 -->
    <form v-else class="space-y-3" @submit.prevent="saveToWorkspace">
      <div
        v-if="isNonWebPage"
        class="ui-surface ui-text-muted rounded-xl px-3 py-2 text-[11px] leading-relaxed"
      >
        当前页面为浏览器内置页，可直接手动输入网址收藏，或点击右上角打开新标签页。
      </div>

      <div
        v-if="existingGroupName"
        class="rounded-xl bg-amber-500/15 px-3 py-1.5 text-[11px] text-amber-600 dark:text-amber-300"
      >
        提示：该网址已存在于「{{ existingGroupName }}」，仍可继续添加
      </div>

      <!-- 图标实时预览 + 名称/网址 -->
      <div class="flex items-center gap-3">
        <SiteIcon
          :icon="{
            mode: form.iconMode,
            src: previewSrc,
            text: form.iconText || makeShortText(form.title || 'W'),
            bgColor: form.bgColor,
          }"
          :title="form.title || '预览'"
          :url="normalizedUrl || undefined"
          :size-px="52"
          :radius-px="14"
        />
        <div class="min-w-0 flex-1 space-y-2">
          <input
            v-model="form.title"
            type="text"
            placeholder="网站名称"
            class="ui-input w-full rounded-xl px-3 py-1.5 text-xs"
          />
          <input
            v-model="form.url"
            type="text"
            placeholder="https://example.com"
            class="ui-input w-full rounded-xl px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <!-- 分组选择与图标模式 -->
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="ui-text-secondary mb-1 flex items-center gap-1 text-[11px]">
            <FolderPlus class="h-3 w-3" />
            目标分组
          </label>
          <SelectMenu v-model="form.groupId" :options="groupSelectOptions" size="md" class="w-full" />
        </div>

        <div>
          <label class="ui-text-secondary mb-1 block text-[11px]">图标样式</label>
          <div class="grid grid-cols-2 gap-1">
            <button
              type="button"
              class="rounded-xl py-1.5 text-[11px] font-medium transition"
              :class="form.iconMode === 'favicon' ? 'ui-btn-accent' : 'ui-btn-secondary'"
              @click="form.iconMode = 'favicon'"
            >
              官网图标
            </button>
            <button
              type="button"
              class="rounded-xl py-1.5 text-[11px] font-medium transition"
              :class="form.iconMode === 'text' ? 'ui-btn-accent' : 'ui-btn-secondary'"
              @click="form.iconMode = 'text'; if (form.bgColor === '#ffffff') form.bgColor = ICON_BG_PALETTE[1]"
            >
              纯文字
            </button>
          </div>
        </div>
      </div>

      <!-- 底色快速选择 -->
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="h-5 w-5 rounded-full border border-slate-300 bg-white transition hover:scale-110"
          :class="form.bgColor === '#ffffff' ? 'ring-2 ring-[var(--accent-color)] ring-offset-1' : ''"
          title="默认白底"
          @click="form.bgColor = '#ffffff'"
        />
        <button
          v-for="color in ICON_BG_PALETTE.slice(0, 8)"
          :key="color"
          type="button"
          class="h-5 w-5 rounded-full transition hover:scale-110"
          :class="form.bgColor === color ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''"
          :style="{ backgroundColor: color }"
          @click="form.bgColor = color"
        />
      </div>

      <div
        v-if="errorMessage"
        class="rounded-xl bg-rose-500/15 px-3 py-1.5 text-[11px] text-rose-500 dark:text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <button
        type="submit"
        class="ui-btn-accent flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold shadow-sm"
      >
        <Plus class="h-4 w-4" />
        添加到 itabs
      </button>
    </form>
  </div>
</template>
