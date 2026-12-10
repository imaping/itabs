import { findBrandByHostname, type BrandSiteEntry } from '@shared/brands'
import { ICON_PROXY_PATH, normalizeSiteOrigin } from '@shared/icon'
import {
  buildFallbackFaviconProviderUrls,
  extractFaviconCandidates,
  sniffImageContentType,
  wrapBrandSvgTextWithPadding,
} from '@shared/siteMeta'
import { getBrowserFaviconUrl, isExtensionRuntime } from './extension'

const ICON_DB_NAME = 'itabs_ext_icon_cache_v1'
const ICON_DB_VERSION = 1
const ICON_STORE_NAME = 'icons'
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 天
const MISS_TTL_MS = 1000 * 60 * 60 * 12 // 12 小时
const MAX_ICON_BYTES = 512 * 1024
const MIN_ICON_BYTES = 24
const MAX_HTML_BYTES = 64 * 1024

interface CachedIconRecord {
  key: string
  status: 'hit' | 'miss'
  blob?: Blob
  mimeType?: string
  updatedAt: number
  expiresAt: number
}

let dbPromise: Promise<IDBDatabase> | null = null
const memoryUrlCache = new Map<string, string | null>()
const inflightMap = new Map<string, Promise<string | undefined>>()

function openIconDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'))
  }
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(ICON_DB_NAME, ICON_DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(ICON_STORE_NAME)) {
        db.createObjectStore(ICON_STORE_NAME, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error || new Error('Failed to open icon cache DB'))
    }
  })

  return dbPromise
}

async function idbGet(key: string): Promise<CachedIconRecord | null> {
  try {
    const db = await openIconDb()
    return await new Promise((resolve) => {
      const tx = db.transaction(ICON_STORE_NAME, 'readonly')
      const req = tx.objectStore(ICON_STORE_NAME).get(key)
      req.onsuccess = () => resolve((req.result as CachedIconRecord | undefined) ?? null)
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

async function idbPut(record: CachedIconRecord): Promise<void> {
  try {
    const db = await openIconDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(ICON_STORE_NAME, 'readwrite')
      tx.objectStore(ICON_STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // 忽略缓存写入异常
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openIconDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(ICON_STORE_NAME, 'readwrite')
      tx.objectStore(ICON_STORE_NAME).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // 忽略异常
  }
}

async function idbClear(): Promise<void> {
  try {
    const db = await openIconDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(ICON_STORE_NAME, 'readwrite')
      tx.objectStore(ICON_STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // 忽略异常
  }
}

export function isIconProxyPath(src?: string): boolean {
  return Boolean(src && src.startsWith(`${ICON_PROXY_PATH}?`))
}

interface ParsedProxyParams {
  siteOrigin: string
  imgUrl?: string
  refresh: boolean
  cacheKey: string
}

function parseIconProxyParams(proxySrc: string, fallbackSiteUrl?: string): ParsedProxyParams | null {
  try {
    const u = new URL(proxySrc, 'https://itabs.local')
    const rawSite = u.searchParams.get('url')?.trim() || fallbackSiteUrl || ''
    const rawImg = u.searchParams.get('img')?.trim() || ''
    const refresh = u.searchParams.get('refresh') === '1'

    const imgUrl = /^https?:\/\//i.test(rawImg) ? rawImg : undefined
    const siteOrigin =
      normalizeSiteOrigin(rawSite) || (imgUrl ? normalizeSiteOrigin(imgUrl) : null)
    if (!siteOrigin) return null

    const cacheKey = imgUrl ? `img:${imgUrl}` : `site:${siteOrigin}`
    return { siteOrigin, imgUrl, refresh, cacheKey }
  } catch {
    return null
  }
}

function setMemoryUrl(cacheKey: string, url: string | null) {
  const prev = memoryUrlCache.get(cacheKey)
  if (prev && prev.startsWith('blob:') && prev !== url) {
    URL.revokeObjectURL(prev)
  }
  memoryUrlCache.set(cacheKey, url)
}

export function getCachedExtensionIconSync(
  proxySrc?: string,
  fallbackSiteUrl?: string,
): { hit: boolean; url?: string } {
  if (!proxySrc || !isExtensionRuntime() || !isIconProxyPath(proxySrc)) {
    return { hit: false }
  }
  const parsed = parseIconProxyParams(proxySrc, fallbackSiteUrl)
  if (!parsed || parsed.refresh) return { hit: false }
  if (!memoryUrlCache.has(parsed.cacheKey)) return { hit: false }
  const val = memoryUrlCache.get(parsed.cacheKey)
  return { hit: true, url: val ?? undefined }
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  headers?: Record<string, string>,
): Promise<Response | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers,
    })
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

async function readLimitedBytes(
  response: Response,
  maxBytes: number,
  allowTruncate = false,
): Promise<Uint8Array | null> {
  if (!response.body) {
    const buf = await response.arrayBuffer().catch(() => null)
    if (!buf) return null
    if (!allowTruncate && buf.byteLength > maxBytes) return null
    return new Uint8Array(buf.slice(0, maxBytes))
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done || !value) break
      if (total + value.byteLength > maxBytes) {
        if (!allowTruncate) {
          await reader.cancel().catch(() => undefined)
          return null
        }
        const remain = maxBytes - total
        if (remain > 0) {
          chunks.push(value.slice(0, remain))
          total += remain
        }
        await reader.cancel().catch(() => undefined)
        break
      }
      chunks.push(value)
      total += value.byteLength
    }
  } catch {
    return null
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

async function tryDownloadImageBlob(candidateUrl: string, timeoutMs = 3500): Promise<Blob | null> {
  const res = await fetchWithTimeout(candidateUrl, timeoutMs, {
    Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  })
  if (!res || !res.ok) return null

  const bytes = await readLimitedBytes(res, MAX_ICON_BYTES, false)
  if (!bytes || bytes.byteLength < MIN_ICON_BYTES) return null

  let urlPath = ''
  try {
    urlPath = new URL(res.url || candidateUrl).pathname
  } catch {
    urlPath = ''
  }

  const contentType = sniffImageContentType(bytes, res.headers.get('content-type') || '', urlPath)
  if (!contentType) return null

  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy], { type: contentType })
}

async function tryFetchBrandSvgBlob(brand: BrandSiteEntry): Promise<Blob | null> {
  const slug = encodeURIComponent(brand.slug)
  const sources = [
    `https://cdn.simpleicons.org/${slug}`,
    `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
  ]

  for (const srcUrl of sources) {
    const res = await fetchWithTimeout(srcUrl, 3200, {
      Accept: 'image/svg+xml,text/plain,*/*;q=0.8',
    })
    if (!res || !res.ok) continue

    const bytes = await readLimitedBytes(res, 128 * 1024, false)
    if (!bytes || bytes.byteLength < MIN_ICON_BYTES) continue

    const rawSvg = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    const wrapped = wrapBrandSvgTextWithPadding(rawSvg, brand.fgColor)
    if (wrapped && wrapped.length >= MIN_ICON_BYTES) {
      return new Blob([wrapped], { type: 'image/svg+xml;charset=utf-8' })
    }
  }

  return null
}

async function discoverSiteIconCandidates(siteOrigin: string): Promise<string[]> {
  const res = await fetchWithTimeout(siteOrigin, 3500, {
    Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
  })
  if (!res || !res.ok) return []

  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('text/html')) return []

  const bytes = await readLimitedBytes(res, MAX_HTML_BYTES, true)
  if (!bytes || bytes.byteLength === 0) return []

  const html = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  try {
    const finalUrl = new URL(res.url || siteOrigin)
    return extractFaviconCandidates(html, finalUrl).slice(0, 4)
  } catch {
    return []
  }
}

async function resolveIconBlob(
  siteOrigin: string,
  options?: { imgUrl?: string; htmlCandidates?: string[] },
): Promise<{ blob: Blob | null; fromBrand: boolean }> {
  const siteUrl = new URL(siteOrigin)

  // 1. 优先命中共享品牌矢量图标库（Simple Icons + 19% 留白包装，与 CF Worker 效果一致）
  if (!options?.imgUrl) {
    const brand = findBrandByHostname(siteUrl.hostname)
    if (brand) {
      const brandBlob = await tryFetchBrandSvgBlob(brand)
      if (brandBlob) {
        return { blob: brandBlob, fromBrand: true }
      }
    }
  }

  // 2. 尝试显式图标 URL、目标站 HTML 高清 apple-touch-icon / SVG / PNG 以及 /favicon.ico（支持内网/NAS）
  const primaryCandidates: string[] = []
  const seen = new Set<string>()
  const pushUnique = (u: string) => {
    if (u && !seen.has(u)) {
      seen.add(u)
      primaryCandidates.push(u)
    }
  }

  if (options?.imgUrl) {
    pushUnique(options.imgUrl)
  }
  if (options?.htmlCandidates?.length) {
    for (const c of options.htmlCandidates.slice(0, 4)) pushUnique(c)
  } else if (!options?.imgUrl) {
    const discovered = await discoverSiteIconCandidates(siteOrigin)
    for (const c of discovered) pushUnique(c)
  }
  pushUnique(`${siteOrigin}/favicon.ico`)

  for (const candidate of primaryCandidates) {
    const blob = await tryDownloadImageBlob(candidate, 3200)
    if (blob) return { blob, fromBrand: false }
  }

  // 3. 尝试 Chrome / Edge 原生 _favicon 接口（覆盖已访问过的任意站点含局域网）
  const nativeFavicon = getBrowserFaviconUrl(siteOrigin, 128)
  if (nativeFavicon) {
    const blob = await tryDownloadImageBlob(nativeFavicon, 2000)
    if (blob) return { blob, fromBrand: false }
  }

  // 4. 公共 Favicon 服务兜底
  for (const fallbackUrl of buildFallbackFaviconProviderUrls(siteUrl.hostname)) {
    const blob = await tryDownloadImageBlob(fallbackUrl, 3200)
    if (blob) return { blob, fromBrand: false }
  }

  return { blob: null, fromBrand: false }
}

/**
 * 在浏览器扩展环境下将规范化 `/api/icon?...` 地址解析为本地缓存 Blob ObjectURL
 */
export async function resolveExtensionIconSrc(
  proxySrc: string,
  options?: { fallbackSiteUrl?: string; htmlCandidates?: string[]; forceRefresh?: boolean },
): Promise<{ url?: string; fromBrand: boolean }> {
  const parsed = parseIconProxyParams(proxySrc, options?.fallbackSiteUrl)
  if (!parsed) return { url: undefined, fromBrand: false }

  const wantRefresh = Boolean(options?.forceRefresh || parsed.refresh)

  if (!wantRefresh && memoryUrlCache.has(parsed.cacheKey)) {
    const cached = memoryUrlCache.get(parsed.cacheKey)
    return { url: cached ?? undefined, fromBrand: false }
  }

  if (!wantRefresh && inflightMap.has(parsed.cacheKey)) {
    const url = await inflightMap.get(parsed.cacheKey)
    return { url, fromBrand: false }
  }

  let hitBrand = false

  const task = (async (): Promise<string | undefined> => {
    // 1. 优先命中 IndexedDB 持久缓存
    if (!wantRefresh) {
      const record = await idbGet(parsed.cacheKey)
      if (record && record.expiresAt > Date.now()) {
        if (record.status === 'hit' && record.blob) {
          const objectUrl = URL.createObjectURL(record.blob)
          setMemoryUrl(parsed.cacheKey, objectUrl)
          return objectUrl
        }
        if (record.status === 'miss') {
          setMemoryUrl(parsed.cacheKey, null)
          return undefined
        }
      }
    }

    // 2. 实时多级抓取并写回 IndexedDB 缓存
    const { blob, fromBrand } = await resolveIconBlob(parsed.siteOrigin, {
      imgUrl: parsed.imgUrl,
      htmlCandidates: options?.htmlCandidates,
    })
    hitBrand = fromBrand

    const now = Date.now()
    if (blob) {
      await idbPut({
        key: parsed.cacheKey,
        status: 'hit',
        blob,
        mimeType: blob.type,
        updatedAt: now,
        expiresAt: now + HIT_TTL_MS,
      })
      const objectUrl = URL.createObjectURL(blob)
      setMemoryUrl(parsed.cacheKey, objectUrl)
      return objectUrl
    }

    await idbPut({
      key: parsed.cacheKey,
      status: 'miss',
      updatedAt: now,
      expiresAt: now + MISS_TTL_MS,
    })
    setMemoryUrl(parsed.cacheKey, null)
    return undefined
  })().finally(() => {
    inflightMap.delete(parsed.cacheKey)
  })

  inflightMap.set(parsed.cacheKey, task)
  const resolvedUrl = await task
  return { url: resolvedUrl, fromBrand: hitBrand }
}

/**
 * 清除单个站点或全部扩展图标缓存（用于手动刷新图标或一键升级）
 */
export async function invalidateExtensionIconCache(proxySrcOrAll?: string): Promise<void> {
  if (!isExtensionRuntime()) return

  if (!proxySrcOrAll || proxySrcOrAll === ICON_PROXY_PATH) {
    for (const url of memoryUrlCache.values()) {
      if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
    }
    memoryUrlCache.clear()
    await idbClear()
    return
  }

  const parsed = parseIconProxyParams(proxySrcOrAll)
  if (!parsed) return

  const prev = memoryUrlCache.get(parsed.cacheKey)
  if (prev && prev.startsWith('blob:')) {
    URL.revokeObjectURL(prev)
  }
  memoryUrlCache.delete(parsed.cacheKey)
  await idbDelete(parsed.cacheKey)
}
