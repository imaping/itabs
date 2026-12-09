import { Hono } from 'hono'
import type { MediaAssetSummary } from '@shared/schema'
import { requireAuth } from '../middleware/auth'
import type { AppEnv } from '../types'

interface MediaRow {
  id: string
  kind: 'wallpaper' | 'icon'
  r2_key: string
  filename: string | null
  mime_type: string
  size_bytes: number
  created_at: number
}

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
}

const MAX_SIZE_BYTES = {
  icon: 1 * 1024 * 1024, // 1 MB
  wallpaper: 8 * 1024 * 1024, // 8 MB
} as const

export const mediaRoutes = new Hono<AppEnv>()

mediaRoutes.get('/', requireAuth, async (c) => {
  const kind = c.req.query('kind')
  const stmt =
    kind === 'wallpaper' || kind === 'icon'
      ? c.env.DB.prepare(
          `SELECT id, kind, r2_key, filename, mime_type, size_bytes, created_at
           FROM media_assets WHERE kind = ? ORDER BY created_at DESC LIMIT 60`,
        ).bind(kind)
      : c.env.DB.prepare(
          `SELECT id, kind, r2_key, filename, mime_type, size_bytes, created_at
           FROM media_assets ORDER BY created_at DESC LIMIT 60`,
        )

  const { results } = await stmt.all<MediaRow>()
  const assets: MediaAssetSummary[] = results.map((r) => ({
    id: r.id,
    kind: r.kind,
    url: `/api/media/file/${r.r2_key}`,
    filename: r.filename,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    createdAt: r.created_at,
  }))
  return c.json({ assets })
})

mediaRoutes.post('/upload', requireAuth, async (c) => {
  const formData = await c.req.formData()
  const fileEntry = formData.get('file')
  const kindRaw = formData.get('kind')
  const kind = kindRaw === 'icon' ? 'icon' : 'wallpaper'

  if (!fileEntry || typeof fileEntry === 'string') {
    return c.json({ error: '请选择要上传的图片文件' }, 400)
  }

  const ext = ALLOWED_MIME_TYPES[fileEntry.type]
  if (!ext) {
    return c.json({ error: '仅支持 JPG / PNG / WebP / GIF / SVG 图片格式' }, 400)
  }

  const limit = MAX_SIZE_BYTES[kind]
  if (fileEntry.size > limit) {
    return c.json(
      { error: `文件过大，${kind === 'icon' ? '图标' : '壁纸'}限制 ${Math.round(limit / 1024 / 1024)}MB 以内` },
      400,
    )
  }

  const id = crypto.randomUUID()
  const r2Key = `${kind}/${id}.${ext}`
  const arrayBuffer = await fileEntry.arrayBuffer()

  await c.env.MEDIA.put(r2Key, arrayBuffer, {
    httpMetadata: {
      contentType: fileEntry.type,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  })

  const now = Date.now()
  await c.env.DB.prepare(
    `INSERT INTO media_assets (id, kind, r2_key, filename, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, kind, r2Key, fileEntry.name || null, fileEntry.type, fileEntry.size, now)
    .run()

  const asset: MediaAssetSummary = {
    id,
    kind,
    url: `/api/media/file/${r2Key}`,
    filename: fileEntry.name || null,
    mimeType: fileEntry.type,
    sizeBytes: fileEntry.size,
    createdAt: now,
  }
  return c.json({ asset }, 201)
})

// R2 静态图片分发（公开可读，带长缓存）
mediaRoutes.get('/file/*', async (c) => {
  const prefix = '/api/media/file/'
  const path = new URL(c.req.url).pathname
  const key = decodeURIComponent(path.slice(prefix.length))

  if (!key || key.includes('..')) {
    return c.json({ error: '无效资源路径' }, 400)
  }

  const object = await c.env.MEDIA.get(key)
  if (!object) {
    return c.json({ error: '图片不存在' }, 404)
  }

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  if (headers.get('content-type')?.includes('svg')) {
    headers.set('content-security-policy', "default-src 'none'; sandbox")
  }

  return new Response(object.body, { headers })
})

mediaRoutes.delete('/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  const row = await c.env.DB.prepare(`SELECT r2_key FROM media_assets WHERE id = ?`)
    .bind(id)
    .first<{ r2_key: string }>()

  if (!row) {
    return c.json({ error: '资源不存在' }, 404)
  }

  await c.env.MEDIA.delete(row.r2_key)
  await c.env.DB.prepare(`DELETE FROM media_assets WHERE id = ?`).bind(id).run()
  return c.json({ ok: true })
})
