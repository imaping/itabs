import { getBuiltinShortcut } from '@shared/builtinLinks'
import type { useUiStore } from '@/stores/useUiStore'

/**
 * 执行 itab:// 内部快捷协议动作；命中返回 true，普通外部网址返回 false
 */
export function executeBuiltinAction(
  rawUrl: string | undefined,
  ui: ReturnType<typeof useUiStore>,
): boolean {
  const shortcut = getBuiltinShortcut(rawUrl)
  if (!shortcut) return false

  switch (shortcut.key) {
    case 'add':
      ui.openAddLinkModal('catalog')
      return true
    case 'store':
      ui.openAddLinkModal('widgets')
      return true
    case 'settings':
      ui.openSettings('appearance')
      return true
    case 'wallpaper':
      ui.showWallpaperModal = true
      return true
  }
}
