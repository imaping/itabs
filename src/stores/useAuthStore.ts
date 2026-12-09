import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/utils/api'

export const useAuthStore = defineStore('auth', () => {
  const accessMode = ref<'public-readonly' | 'private'>('public-readonly')
  const authenticated = ref(false)
  const passwordConfigured = ref(true)
  const initialized = ref(false)
  const loading = ref(false)

  const canEdit = computed(() => authenticated.value)
  const needsLoginToView = computed(
    () => initialized.value && accessMode.value === 'private' && !authenticated.value,
  )

  async function refreshStatus() {
    try {
      const res = await api.getAuthStatus()
      accessMode.value = res.accessMode
      authenticated.value = res.authenticated
      passwordConfigured.value = res.passwordConfigured
    } catch {
      // 离线模式下默认只读
      authenticated.value = false
    } finally {
      initialized.value = true
    }
  }

  async function login(password: string) {
    loading.value = true
    try {
      await api.login(password)
      authenticated.value = true
      passwordConfigured.value = true
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    loading.value = true
    try {
      await api.logout()
      authenticated.value = false
    } finally {
      loading.value = false
    }
  }

  return {
    accessMode,
    authenticated,
    passwordConfigured,
    initialized,
    loading,
    canEdit,
    needsLoginToView,
    refreshStatus,
    login,
    logout,
  }
})
