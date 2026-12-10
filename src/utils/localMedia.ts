import type { LocalWallpaperMeta } from '@shared/schema'

export const LOCAL_WALLPAPER_PREFIX = 'local-wallpaper://'
export const MAX_LOCAL_WALLPAPERS = 7
export const MAX_LOCAL_WALLPAPER_BYTES = 12 * 1024 * 1024 // 12 MB
export const MAX_UPLOAD_ICON_SOURCE_BYTES = 5 * 1024 * 1024 // 5 MB 原始文件上限
export const MAX_ICON_DATA_URL_LENGTH = 60000

const DB_NAME = 'itabs_local_media_v1'
const DB_VERSION = 1
const WALLPAPER_STORE = 'wallpapers'

interface StoredWallpaperRecord {
  id: string
  blob: Blob
  filename: string
  mimeType: string
  sizeBytes: number
  createdAt: number
}

export interface LocalWallpaperEntry extends LocalWallpaperMeta {
  previewUrl: string
}

let dbPromise: Promise<IDBDatabase> | null = null
const objectUrlCache = new Map<string, string>()

export function buildLocalWallpaperRef(id: string): string {
  return `${LOCAL_WALLPAPER_PREFIX}${id}`
}

export function isLocalWallpaperRef(value?: string | null): boolean {
  return Boolean(value && value.startsWith(LOCAL_WALLPAPER_PREFIX))
}

export function extractLocalWallpaperId(refOrId: string): string {
  return isLocalWallpaperRef(refOrId) ? refOrId.slice(LOCAL_WALLPAPER_PREFIX.length) : refOrId
}

function openMediaDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前浏览器环境不支持 IndexedDB 本地存储'))
  }
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(WALLPAPER_STORE)) {
        const store = db.createObjectStore(WALLPAPER_STORE, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error || new Error('无法打开本地壁纸数据库'))
    }
  })

  return dbPromise
}

function getOrCreateObjectUrl(id: string, blob: Blob): string {
  const existing = objectUrlCache.get(id)
  if (existing) return existing
  const url = URL.createObjectURL(blob)
  objectUrlCache.set(id, url)
  return url
}

function revokeObjectUrl(id: string) {
  const existing = objectUrlCache.get(id)
  if (existing) {
    URL.revokeObjectURL(existing)
    objectUrlCache.delete(id)
  }
}

function toMeta(rec: StoredWallpaperRecord): LocalWallpaperEntry {
  return {
    id: rec.id,
    refUrl: buildLocalWallpaperRef(rec.id),
    filename: rec.filename,
    mimeType: rec.mimeType,
    sizeBytes: rec.sizeBytes,
    createdAt: rec.createdAt,
    previewUrl: getOrCreateObjectUrl(rec.id, rec.blob),
  }
}

export async function listLocalWallpapers(): Promise<LocalWallpaperEntry[]> {
  const db = await openMediaDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readonly')
    const store = tx.objectStore(WALLPAPER_STORE)
    const req = store.getAll()
    req.onsuccess = () => {
      const records = (req.result as StoredWallpaperRecord[]) || []
      records.sort((a, b) => b.createdAt - a.createdAt)
      resolve(records.map(toMeta))
    }
    req.onerror = () => reject(req.error || new Error('读取本地壁纸失败'))
  })
}

export async function getLocalWallpaperRecord(refOrId: string): Promise<StoredWallpaperRecord | null> {
  const id = extractLocalWallpaperId(refOrId)
  if (!id) return null
  const db = await openMediaDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readonly')
    const req = tx.objectStore(WALLPAPER_STORE).get(id)
    req.onsuccess = () => resolve((req.result as StoredWallpaperRecord | undefined) || null)
    req.onerror = () => reject(req.error || new Error('读取壁纸记录失败'))
  })
}

export async function resolveLocalWallpaperObjectUrl(refOrId: string): Promise<string | null> {
  const id = extractLocalWallpaperId(refOrId)
  if (!id) return null
  const cached = objectUrlCache.get(id)
  if (cached) return cached
  const rec = await getLocalWallpaperRecord(id)
  if (!rec) return null
  return getOrCreateObjectUrl(rec.id, rec.blob)
}

export async function saveLocalWallpaper(file: File): Promise<LocalWallpaperEntry> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择有效的图片文件（JPG / PNG / WebP / GIF）')
  }
  if (file.size > MAX_LOCAL_WALLPAPER_BYTES) {
    throw new Error('壁纸图片不能超过 12 MB')
  }

  const existing = await listLocalWallpapers()
  if (existing.length >= MAX_LOCAL_WALLPAPERS) {
    throw new Error(`本地壁纸最多保存 ${MAX_LOCAL_WALLPAPERS} 张，请先删除旧壁纸再上传`)
  }

  const record: StoredWallpaperRecord = {
    id: `wp-${crypto.randomUUID().slice(0, 12)}`,
    blob: file,
    filename: file.name || '本地壁纸',
    mimeType: file.type || 'image/jpeg',
    sizeBytes: file.size,
    createdAt: Date.now(),
  }

  const db = await openMediaDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readwrite')
    tx.objectStore(WALLPAPER_STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error || new Error('保存本地壁纸失败'))
  })

  return toMeta(record)
}

export async function deleteLocalWallpaper(refOrId: string): Promise<void> {
  const id = extractLocalWallpaperId(refOrId)
  if (!id) return
  const db = await openMediaDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readwrite')
    tx.objectStore(WALLPAPER_STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error || new Error('删除本地壁纸失败'))
  })
  revokeObjectUrl(id)
}

export async function downloadLocalWallpaper(refOrId: string): Promise<boolean> {
  const rec = await getLocalWallpaperRecord(refOrId)
  if (!rec) return false
  const url = URL.createObjectURL(rec.blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = rec.filename || `wallpaper-${rec.id}.jpg`
    a.click()
    return true
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

// ===== 自定义图标前端压缩（最大 128×128，导出紧凑 Data URL，支持随备份与 WebDAV 迁移） =====

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('读取图标文件失败'))
    }
    reader.onerror = () => reject(new Error('读取图标文件失败'))
    reader.readAsDataURL(file)
  })
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法解析该图片文件'))
    img.src = src
  })
}

export async function compressIconFileToDataUrl(file: File, maxDimension = 128): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择有效的图片文件')
  }
  if (file.size > MAX_UPLOAD_ICON_SOURCE_BYTES) {
    throw new Error('原始图标图片不能超过 5 MB')
  }

  // 小体积矢量 SVG 直接内联，保持高清且极小
  if (file.type === 'image/svg+xml' && file.size <= 24 * 1024) {
    const svgDataUrl = await readFileAsDataUrl(file)
    if (svgDataUrl.length <= MAX_ICON_DATA_URL_LENGTH) {
      return svgDataUrl
    }
  }

  const tempUrl = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(tempUrl)
    const srcW = img.naturalWidth || img.width || maxDimension
    const srcH = img.naturalHeight || img.height || maxDimension

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH))
    const targetW = Math.max(1, Math.round(srcW * scale))
    const targetH = Math.max(1, Math.round(srcH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('浏览器画布初始化失败')
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.clearRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    // 优先导出 WebP（支持透明且体积极小），不支持时回退 PNG
    const webpHigh = canvas.toDataURL('image/webp', 0.86)
    if (webpHigh.startsWith('data:image/webp') && webpHigh.length <= MAX_ICON_DATA_URL_LENGTH) {
      return webpHigh
    }

    const webpCompact = canvas.toDataURL('image/webp', 0.7)
    if (webpCompact.startsWith('data:image/webp') && webpCompact.length <= MAX_ICON_DATA_URL_LENGTH) {
      return webpCompact
    }

    const pngUrl = canvas.toDataURL('image/png')
    if (pngUrl.length <= MAX_ICON_DATA_URL_LENGTH) {
      return pngUrl
    }

    // 极端复杂图像进一步降至 96×96 压缩
    const fallbackCanvas = document.createElement('canvas')
    const smallScale = Math.min(1, 96 / Math.max(srcW, srcH))
    fallbackCanvas.width = Math.max(1, Math.round(srcW * smallScale))
    fallbackCanvas.height = Math.max(1, Math.round(srcH * smallScale))
    const fCtx = fallbackCanvas.getContext('2d')
    if (!fCtx) throw new Error('浏览器画布初始化失败')
    fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height)
    const jpegFallback = fallbackCanvas.toDataURL('image/jpeg', 0.82)
    if (jpegFallback.length <= MAX_ICON_DATA_URL_LENGTH) {
      return jpegFallback
    }
    throw new Error('压缩后的图标体积仍过大，请更换更简洁的图片')
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}
