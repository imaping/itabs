import { Hono } from 'hono'
import { findBrandByHostname, type BrandSiteEntry } from '@shared/brands'
import type { AppEnv, WorkerBindings } from '../types'
import { getAccessMode } from '../types'
import {
  MAX_HTML_BYTES,
  extractFaviconCandidates,
  parsePublicHttpUrl,
  readLimitedBytes,
  readLimitedText,
  safeFetch,
  sha256Hex,
} from '../utils/site'

const MAX_ICON_BYTES = 512 * 1024 // 512 KB
const MIN_ICON_BYTES = 24
const ICON_CACHE_VERSION = 'v2'
const ICON_CACHE_MAX_AGE = 60 * 60 * 24 * 30 // 30 天
const MISS_CACHE_TTL_SECONDS = 60 * 60 * 12 // 12 小时

export interface ResolvedIconAsset {
  bytes: Uint8Array
  contentType: string
  sourceUrl: string
}

const VALID_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/ico',
  'image/icon',
])

function sniffImageContentType(bytes: Uint8Array, headerType: string, urlPath: string): string | null {
  const mime = headerType.split(';')[0].trim().toLowerCase()

  // 明确拦截 HTML / JSON / JS / CSS 等错误回包
  if (
    mime.startsWith('text/html') ||
    mime.startsWith('application/json') ||
    mime.startsWith('application/javascript') ||
    mime.startsWith('text/css')
  ) {
    return null
  }

  // 二进制魔数检测
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  // ICO (00 00 01 00) 或 CUR (00 00 02 00)
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && (bytes[2] === 0x01 || bytes[2] === 0x02) && bytes[3] === 0x00) {
    return 'image/x-icon'
  }

  // 检查文本头部是否为 SVG 或误返的 HTML（兼容 UTF-8 BOM）
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.slice(0, 512))
    .replace(/^\uFEFF/, '')
    .trimStart()
  if (/^<!doctype\s+html|^<html\b|^<head\b|^<body\b/i.test(headText)) {
    return null
  }
  if (/^<svg\b/i.test(headText) || (/^<\?xml\b/i.test(headText) && /<svg\b/i.test(headText))) {
    return 'image/svg+xml'
  }

  if (VALID_IMAGE_MIMES.has(mime)) {
    return mime === 'image/jpg' ? 'image/jpeg' : mime
  }

  // 部分站点对 .ico 返回 text/plain 或 application/octet-stream，做后缀兜底
  const lowerPath = urlPath.toLowerCase()
  if (mime === 'application/octet-stream' && lowerPath.endsWith('.ico')) {
    return 'image/x-icon'
  }

  return null
}

async function tryDownloadImage(candidateUrl: string, timeoutMs = 3500): Promise<ResolvedIconAsset | null> {
  const fetched = await safeFetch(candidateUrl, {
    timeoutMs,
    headers: {
      Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    },
  })
  if (!fetched) return null

  const { response, finalUrl } = fetched
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    return null
  }

  const bytes = await readLimitedBytes(response, MAX_ICON_BYTES, false)
  if (!bytes || bytes.byteLength < MIN_ICON_BYTES) {
    return null
  }

  const contentType = sniffImageContentType(
    bytes,
    response.headers.get('content-type') || '',
    finalUrl.pathname,
  )
  if (!contentType) {
    return null
  }

  return {
    bytes,
    contentType,
    sourceUrl: finalUrl.toString(),
  }
}

async function discoverSiteCandidates(siteUrl: URL): Promise<string[]> {
  const fetched = await safeFetch(siteUrl.origin, {
    timeoutMs: 3500,
    headers: {
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    },
  })
  if (!fetched) return []

  const { response, finalUrl } = fetched
  const contentType = response.headers.get('content-type') || ''
  if (!response.ok || !contentType.includes('text/html')) {
    await response.body?.cancel().catch(() => undefined)
    return []
  }

  const html = await readLimitedText(response, MAX_HTML_BYTES)
  return extractFaviconCandidates(html, finalUrl).slice(0, 4)
}

function buildFallbackProviderUrls(hostname: string): string[] {
  const encoded = encodeURIComponent(hostname)
  return [
    `https://icons.duckduckgo.com/ip3/${encoded}.ico`,
    // Google s2/favicons 在找不到图标时会返回 HTTP 404（带默认小地球），tryDownloadImage 检查 res.ok 会自动跳过
    `https://www.google.com/s2/favicons?domain=${encoded}&sz=128`,
    `https://favicon.im/${encoded}?larger=true`,
  ]
}

/**
 * 将 Simple Icons 24x24 原始矢量 SVG 包装为带 19% 四周安全留白的标准 100x100 品牌图标 SVG
 */
function wrapBrandSvgWithPadding(rawSvg: string, fgColor: string): Uint8Array | null {
  const cleaned = rawSvg.replace(/^\uFEFF/, '').trim()
  const openTagMatch = /<svg\b[^>]*>/i.exec(cleaned)
  const closeIdx = cleaned.toLowerCase().lastIndexOf('</svg>')
  if (!openTagMatch || closeIdx === -1) return null

  const innerStart = openTagMatch.index + openTagMatch[0].length
  let inner = cleaned.slice(innerStart, closeIdx).trim()
  if (!inner) return null

  // 去掉无用 title 与固有 fill，由外层 <g> 统一赋予品牌前景色
  inner = inner
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/\s+fill=["'][^"']*["']/gi, '')
    .trim()
  if (!inner) return null

  const safeColor = /^#[0-9a-f]{3,8}$/i.test(fgColor) ? fgColor : '#ffffff'
  const viewBoxMatch = /\bviewBox=["']\s*0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*["']/i.exec(
    openTagMatch[0],
  )
  const vbWidth = viewBoxMatch ? Number(viewBoxMatch[1]) : 24
  const vbHeight = viewBoxMatch ? Number(viewBoxMatch[2]) : 24
  const vbMax = Math.max(vbWidth, vbHeight, 1)

  // 图标主体占画布 62%，四周留出约 19% 黄金安全边距（对齐 iTab / iOS 桌面图标比例）
  const scale = Number((62 / vbMax).toFixed(4))
  const offsetX = Number(((100 - vbWidth * scale) / 2).toFixed(2))
  const offsetY = Number(((100 - vbHeight * scale) / 2).toFixed(2))

  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(${offsetX} ${offsetY}) scale(${scale})" fill="${safeColor}">${inner}</g></svg>`
  return new TextEncoder().encode(wrapped)
}

async function tryFetchBrandVectorIcon(brand: BrandSiteEntry): Promise<ResolvedIconAsset | null> {
  const slug = encodeURIComponent(brand.slug)
  const sources = [
    `https://cdn.simpleicons.org/${slug}`,
    `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
  ]

  for (const srcUrl of sources) {
    const fetched = await safeFetch(srcUrl, {
      timeoutMs: 3200,
      headers: {
        Accept: 'image/svg+xml,text/plain,*/*;q=0.8',
      },
    })
    if (!fetched) continue

    const { response } = fetched
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined)
      continue
    }

    const rawBytes = await readLimitedBytes(response, 128 * 1024, false)
    if (!rawBytes || rawBytes.byteLength < MIN_ICON_BYTES) continue

    const rawSvg = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes)
    const wrappedBytes = wrapBrandSvgWithPadding(rawSvg, brand.fgColor)
    if (wrappedBytes && wrappedBytes.byteLength >= MIN_ICON_BYTES) {
      return {
        bytes: wrappedBytes,
        contentType: 'image/svg+xml',
        sourceUrl: srcUrl,
      }
    }
  }

  return null
}

export async function buildIconCacheHash(siteOrigin: string, imgUrl?: URL | null): Promise<string> {
  const canonical = imgUrl ? `img:${imgUrl.toString()}` : `site:${siteOrigin}`
  return (await sha256Hex(canonical)).slice(0, 32)
}

export function buildIconR2Key(cacheHash: string): string {
  return `icon-cache/${ICON_CACHE_VERSION}/${cacheHash}`
}

/**
 * 解析、抓取并把图标写入 R2 持久化缓存；供 /api/icon 与 /api/meta/fetch 复用
 */
export async function resolveAndCacheIcon(
  env: WorkerBindings,
  siteUrl: URL,
  options?: {
    imgUrl?: URL | null
    htmlCandidates?: string[]
    refresh?: boolean
    skipR2Check?: boolean
  },
): Promise<{
  asset: ResolvedIconAsset | null
  cacheHash: string
  fromCache: 'r2' | 'miss-cache' | 'brand' | 'origin' | 'none'
}> {
  const cacheHash = await buildIconCacheHash(siteUrl.origin, options?.imgUrl)
  const r2Key = buildIconR2Key(cacheHash)
  const missKey = `icon:miss:${ICON_CACHE_VERSION}:${cacheHash}`

  if (!options?.refresh) {
    if (!options?.skipR2Check) {
      const cachedObj = await env.MEDIA.get(r2Key)
      if (cachedObj) {
        const contentType = cachedObj.httpMetadata?.contentType || 'image/png'
        const bytes = new Uint8Array(await cachedObj.arrayBuffer())
        if (bytes.byteLength >= MIN_ICON_BYTES) {
          return {
            asset: { bytes, contentType, sourceUrl: r2Key },
            cacheHash,
            fromCache: 'r2',
          }
        }
      }
    }

    const missed = await env.CACHE.get(missKey)
    if (missed) {
      return { asset: null, cacheHash, fromCache: 'miss-cache' }
    }
  }

  // 第一层：未显式指定外部图片 URL 时，优先命中共享品牌库（矢量 SVG + 安全留白）并落盘 R2
  let resolved: ResolvedIconAsset | null = null
  let hitBrand = false
  if (!options?.imgUrl) {
    const brand = findBrandByHostname(siteUrl.hostname)
    if (brand) {
      resolved = await tryFetchBrandVectorIcon(brand)
      if (resolved) hitBrand = true
    }
  }

  // 第二层：品牌库未命中或拉取失败时，按 apple-touch-icon 优先 -> 高清图标 -> /favicon.ico 抓取
  if (!resolved) {
    const primaryCandidates: string[] = []
    const seen = new Set<string>()
    const pushUnique = (u: string) => {
      if (!seen.has(u)) {
        seen.add(u)
        primaryCandidates.push(u)
      }
    }

    if (options?.imgUrl) {
      pushUnique(options.imgUrl.toString())
    }
    if (options?.htmlCandidates?.length) {
      for (const c of options.htmlCandidates.slice(0, 4)) {
        pushUnique(c)
      }
    } else if (!options?.imgUrl) {
      const discovered = await discoverSiteCandidates(siteUrl)
      for (const c of discovered) {
        pushUnique(c)
      }
    }

    pushUnique(`${siteUrl.origin}/favicon.ico`)

    for (const candidate of primaryCandidates) {
      resolved = await tryDownloadImage(candidate, 3200)
      if (resolved) break
    }
  }

  // 源站抓取均失败时，按顺序尝试公共 Favicon 兜底服务并转存 R2
  if (!resolved) {
    for (const fallbackUrl of buildFallbackProviderUrls(siteUrl.hostname)) {
      resolved = await tryDownloadImage(fallbackUrl, 3200)
      if (resolved) break
    }
  }

  if (resolved) {
    await env.MEDIA.put(r2Key, resolved.bytes, {
      httpMetadata: {
        contentType: resolved.contentType,
        cacheControl: `public, max-age=${ICON_CACHE_MAX_AGE}, immutable`,
      },
      customMetadata: {
        origin: siteUrl.origin,
        sourceUrl: resolved.sourceUrl.slice(0, 512),
        updatedAt: String(Date.now()),
      },
    })
    if (options?.refresh) {
      await env.CACHE.delete(missKey).catch(() => undefined)
    }
    return { asset: resolved, cacheHash, fromCache: hitBrand ? 'brand' : 'origin' }
  }

  await env.CACHE.put(missKey, '1', { expirationTtl: MISS_CACHE_TTL_SECONDS }).catch(() => undefined)
  return { asset: null, cacheHash, fromCache: 'none' }
}

function buildImageResponse(
  body: ReadableStream | Uint8Array,
  contentType: string,
  cacheTag: string,
  etag?: string,
): Response {
  const headers = new Headers()
  headers.set('content-type', contentType)
  headers.set('cache-control', `public, max-age=${ICON_CACHE_MAX_AGE}, stale-while-revalidate=86400`)
  headers.set('x-content-type-options', 'nosniff')
  headers.set('x-icon-cache', cacheTag)
  if (etag) {
    headers.set('etag', etag)
  }
  if (contentType.includes('svg')) {
    headers.set('content-security-policy', "default-src 'none'; sandbox")
  }
  return new Response(body, { status: 200, headers })
}

export function buildIconEdgeCacheKey(requestUrl: string, cacheHash: string): Request {
  const reqOrigin = new URL(requestUrl).origin
  return new Request(`${reqOrigin}/api/icon/__edge/${ICON_CACHE_VERSION}/${cacheHash}`, { method: 'GET' })
}

export async function purgeIconEdgeCache(requestUrl: string, cacheHash: string): Promise<void> {
  if (typeof caches === 'undefined' || !caches.default) return
  try {
    await caches.default.delete(buildIconEdgeCacheKey(requestUrl, cacheHash))
  } catch {
    // 忽略本地开发或边缘缓存删除异常
  }
}

export const iconRoutes = new Hono<AppEnv>()

iconRoutes.get('/', async (c) => {
  // 私密模式下未登录拒绝访问，公开只读模式直接放行
  if (getAccessMode(c.env) === 'private' && !c.get('isAuthenticated')) {
    return c.body(null, 401)
  }

  const rawUrl = c.req.query('url')?.trim() || ''
  const rawImg = c.req.query('img')?.trim() || ''
  const wantRefresh = c.req.query('refresh') === '1' && Boolean(c.get('isAuthenticated'))

  const imgUrl = rawImg ? parsePublicHttpUrl(rawImg) : null
  const siteUrl = parsePublicHttpUrl(rawUrl) || (imgUrl ? parsePublicHttpUrl(imgUrl.origin) : null)

  if (!siteUrl) {
    return c.body(null, 400)
  }

  const cacheHash = await buildIconCacheHash(siteUrl.origin, imgUrl)
  const edgeCacheKey = buildIconEdgeCacheKey(c.req.url, cacheHash)
  const edgeCache = typeof caches !== 'undefined' ? caches.default : undefined

  const scheduleBg = (task: Promise<unknown>) => {
    try {
      c.executionCtx.waitUntil(task.catch(() => undefined))
    } catch {
      void task.catch(() => undefined)
    }
  }

  // 1. 优先命中 Cloudflare Edge Cache
  if (!wantRefresh && edgeCache) {
    const edgeHit = await edgeCache.match(edgeCacheKey)
    if (edgeHit) {
      return edgeHit
    }
  }

  // 2. 命中 R2 持久化存储（流式透传，零额外内存拷贝）
  const r2Key = buildIconR2Key(cacheHash)
  if (!wantRefresh) {
    const r2Obj = await c.env.MEDIA.get(r2Key)
    if (r2Obj) {
      const contentType = r2Obj.httpMetadata?.contentType || 'image/png'
      const res = buildImageResponse(r2Obj.body, contentType, 'R2', r2Obj.httpEtag)
      if (edgeCache) {
        scheduleBg(edgeCache.put(edgeCacheKey, res.clone()))
      }
      return res
    }
  }

  // 3. 源站 / 公共 Favicon 服务抓取并写入 R2
  const { asset } = await resolveAndCacheIcon(c.env, siteUrl, {
    imgUrl,
    refresh: wantRefresh,
    skipR2Check: !wantRefresh,
  })

  if (!asset) {
    const missHeaders = new Headers()
    missHeaders.set('cache-control', 'public, max-age=3600')
    missHeaders.set('x-icon-cache', 'MISS')
    return new Response(null, { status: 404, headers: missHeaders })
  }

  const res = buildImageResponse(asset.bytes, asset.contentType, 'ORIGIN')
  if (edgeCache) {
    scheduleBg(edgeCache.put(edgeCacheKey, res.clone()))
  }
  return res
})
