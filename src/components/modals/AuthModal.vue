<script setup lang="ts">
import { ref } from 'vue'
import { Loader2, Lock, LogOut, ShieldCheck, Unlock, X } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const password = ref('')
const errorText = ref('')

async function handleLogin() {
  if (!password.value.trim()) {
    errorText.value = '请输入管理密码'
    return
  }
  errorText.value = ''
  try {
    await auth.login(password.value)
    password.value = ''
    await workspace.pullFromCloud(true)
    ui.notify('已解锁编辑与云同步权限', 'success')
    ui.showAuthModal = false
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '验证失败'
  }
}

async function handleLogout() {
  await auth.logout()
  ui.notify('已切换回只读浏览模式', 'info')
  ui.showAuthModal = false
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="ui.showAuthModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      @click.self="ui.showAuthModal = false"
    >
      <div class="glass-panel w-full max-w-sm rounded-3xl p-6 text-white shadow-2xl">
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Unlock v-if="auth.canEdit" class="h-5 w-5 text-emerald-400" />
            <Lock v-else class="h-5 w-5 text-indigo-300" />
            <h2 class="text-base font-semibold">
              {{ auth.canEdit ? '个人编辑模式已解锁' : '解锁编辑权限' }}
            </h2>
          </div>
          <button
            type="button"
            aria-label="关闭认证弹窗"
            class="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            @click="ui.showAuthModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="auth.canEdit" class="space-y-4">
          <div class="rounded-2xl border border-emerald-400/25 bg-emerald-500/12 p-3.5 text-xs text-emerald-100">
            <div class="flex items-center gap-1.5 font-medium">
              <ShieldCheck class="h-4 w-4 text-emerald-300" />
              当前拥有完整编辑、R2 上传与 D1 自动云同步权限
            </div>
            <p class="mt-1.5 text-emerald-100/75">
              访问模式：{{ auth.accessMode === 'private' ? '全站私密锁' : '公开只读 + 解锁编辑' }} · 云端版本 v{{ workspace.revision }}
            </p>
          </div>

          <button
            type="button"
            :disabled="auth.loading"
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-white/12 py-2.5 text-xs font-medium text-white transition hover:bg-rose-500/35"
            @click="handleLogout"
          >
            <LogOut class="h-4 w-4" />
            退出并锁定为只读模式
          </button>
        </div>

        <form v-else class="space-y-4" @submit.prevent="handleLogin">
          <p class="text-xs leading-relaxed text-white/70">
            当前处于只读模式，可直接浏览和点击网址。输入你在 Cloudflare Secret（或本地 <code class="rounded bg-white/10 px-1">.dev.vars</code>）配置的 <code class="rounded bg-white/10 px-1">ADMIN_PASSWORD</code> 即可解锁增删改与云同步。
          </p>

          <div
            v-if="!auth.passwordConfigured"
            class="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-100"
          >
            检测到服务端尚未配置 <code>ADMIN_PASSWORD</code>，请先参考 README 配置密钥后再解锁。
          </div>

          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="请输入管理密码"
            class="w-full rounded-xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder-white/45 outline-none focus:border-indigo-400"
          />

          <p v-if="errorText" class="text-xs text-rose-300">{{ errorText }}</p>

          <button
            type="submit"
            :disabled="auth.loading"
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:opacity-60"
          >
            <Loader2 v-if="auth.loading" class="h-4 w-4 animate-spin" />
            立即解锁
          </button>
        </form>
      </div>
    </div>
  </Transition>
</template>
