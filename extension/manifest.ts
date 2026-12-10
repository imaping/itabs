export type ExtensionBrowserTarget = 'chrome' | 'firefox'

export interface ExtensionManifest {
  manifest_version: 3
  name: string
  short_name: string
  version: string
  description: string
  icons: Record<'16' | '32' | '48' | '128', string>
  chrome_url_overrides: {
    newtab: string
  }
  action: {
    default_title: string
    default_popup: string
    default_icon: Record<'16' | '32' | '48' | '128', string>
  }
  background:
    | { service_worker: string; type: 'module' }
    | { scripts: string[]; type: 'module' }
  permissions: string[]
  optional_permissions: string[]
  host_permissions: string[]
  browser_specific_settings?: {
    gecko: {
      id: string
      strict_min_version: string
    }
  }
}

export function buildExtensionManifest(
  target: ExtensionBrowserTarget,
  version: string,
): ExtensionManifest {
  const icons = {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
    '48': 'icons/icon-48.png',
    '128': 'icons/icon-128.png',
  } as const

  const base: ExtensionManifest = {
    manifest_version: 3,
    name: 'itabs · 个人网址导航起始页',
    short_name: 'itabs',
    version,
    description:
      '免服务端、本地优先的高颜值新标签页网址导航，支持小组件、书签直导、一键收藏与 WebDAV 跨设备同步',
    icons: { ...icons },
    chrome_url_overrides: {
      newtab: 'index.html',
    },
    action: {
      default_title: '收藏到 itabs',
      default_popup: 'popup.html',
      default_icon: { ...icons },
    },
    background:
      target === 'firefox'
        ? { scripts: ['background.js'], type: 'module' }
        : { service_worker: 'background.js', type: 'module' },
    permissions:
      target === 'firefox'
        ? ['activeTab', 'storage', 'contextMenus']
        : ['activeTab', 'storage', 'contextMenus', 'favicon'],
    optional_permissions: ['bookmarks'],
    host_permissions: ['http://*/*', 'https://*/*'],
  }

  if (target === 'firefox') {
    base.browser_specific_settings = {
      gecko: {
        id: 'itabs@local.extension',
        strict_min_version: '109.0',
      },
    }
  }

  return base
}
