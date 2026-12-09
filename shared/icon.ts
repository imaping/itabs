import type { LinkIconConfig } from './schema'

export const ICON_PROXY_PATH = '/api/icon'
export const ICON_ASSET_VERSION = '2'

/**
 * 规范化为合法的 http/https 站点 origin；非法输入返回 null
 */
export function normalizeSiteOrigin(rawUrl?: string): string | null {
  if (!rawUrl) return null
  const clean = rawUrl.trim()
  if (!clean) return null
  const withScheme = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.origin
  } catch {
    return null
  }
}

/**
 * 构造统一的服务端图标代理 URL（由 Cloudflare Worker + R2 + Edge Cache 托管）
 */
export function buildIconProxyUrl(
  siteUrl: string,
  options?: { img?: string; refresh?: boolean; version?: number },
): string {
  const origin = normalizeSiteOrigin(siteUrl)
  if (!origin) return ''

  const params = new URLSearchParams()
  params.set('url', origin)

  if (options?.img) {
    const imgTrimmed = options.img.trim()
    if (/^https?:\/\//i.test(imgTrimmed)) {
      params.set('img', imgTrimmed)
    }
  }
  if (options?.refresh) {
    params.set('refresh', '1')
  }
  params.set('v', options?.version ? String(options.version) : ICON_ASSET_VERSION)

  return `${ICON_PROXY_PATH}?${params.toString()}`
}

/**
 * 判断某个 URL 是否只是盲拼的根目录 /favicon.ico
 */
function isGenericRootFavicon(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    return u.pathname.toLowerCase() === '/favicon.ico' && !u.search
  } catch {
    return false
  }
}

/**
 * 判断图标地址是否已处于本地/托管链路（同源代理、R2 媒体、内联 data URI）
 */
export function isManagedIconUrl(src?: string): boolean {
  if (!src) return false
  return src.startsWith('/') || src.startsWith('data:image/')
}

/**
 * 统一解析最终给 <img> 使用的图标地址：
 * - text 模式返回 undefined
 * - upload 模式直接返回已托管地址（R2 / data URI）
 * - favicon 模式统一收口到 /api/icon 代理，杜绝第三方外链直连
 */
export function resolveIconImageSrc(icon: LinkIconConfig, siteUrl?: string): string | undefined {
  if (icon.mode === 'text') return undefined

  const rawSrc = icon.src?.trim()
  if (icon.mode === 'upload') {
    return rawSrc || undefined
  }

  if (rawSrc) {
    if (isManagedIconUrl(rawSrc)) {
      if (rawSrc.startsWith(`${ICON_PROXY_PATH}?`) && !/[?&]v=/.test(rawSrc)) {
        return `${rawSrc}&v=${ICON_ASSET_VERSION}`
      }
      return rawSrc
    }
    if (/^https?:\/\//i.test(rawSrc)) {
      const targetSite = siteUrl || rawSrc
      // 旧数据若只是盲拼的 /favicon.ico，不传 img 参数，让服务端重新解析更清晰的 SVG/PNG
      const explicitImg = isGenericRootFavicon(rawSrc) ? undefined : rawSrc
      return buildIconProxyUrl(targetSite, explicitImg ? { img: explicitImg } : undefined) || undefined
    }
  }

  if (siteUrl) {
    return buildIconProxyUrl(siteUrl) || undefined
  }

  return undefined
}
