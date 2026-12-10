import { isExtensionRuntime } from './extension'

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  if (import.meta.env.DEV || isExtensionRuntime()) return

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 忽略本地非 HTTPS 或隐私模式下注册失败
    })
  })
}
