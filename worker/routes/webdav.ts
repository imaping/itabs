import { Hono } from 'hono'
import { z } from 'zod'
import { ItabBackupEnvelopeSchema, WorkspacePayloadSchema } from '@shared/schema'
import type { AppEnv } from '../types'
import { isPrivateOrBlockedHost, parsePublicHttpUrl, readLimitedBytes } from '../utils/site'

const MAX_WEBDAV_PAYLOAD_BYTES = 4 * 1024 * 1024 // 4 MB 上限
const WEBDAV_TIMEOUT_MS = 12000
const MAX_REDIRECTS = 3

const WebDavAuthRequestSchema = z.object({
  endpoint: z.string().min(1).max(1024),
  username: z.string().max(256).default(''),
  password: z.string().max(256).default(''),
  remotePath: z.string().min(1).max(512).default('/itabs/workspace.itabdata'),
})

const WebDavPushRequestSchema = WebDavAuthRequestSchema.extend({
  envelope: ItabBackupEnvelopeSchema,
})

function encodeBasicAuth(username: string, password: string): string | null {
  if (!username && !password) return null
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return `Basic ${btoa(binary)}`
}

/**
 * 规范化 WebDAV 相对路径，过滤空段及目录穿越段，并返回按段 URL 编码后的结果
 */
function normalizeRemoteSegments(rawPath: string): string[] {
  return rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s !== '.' && s !== '..')
}

function buildWebDavUrls(endpointRaw: string, remotePathRaw: string): {
  baseUrl: URL
  targetUrl: URL
  parentDirUrls: URL[]
} | null {
  const baseUrl = parsePublicHttpUrl(endpointRaw)
  if (!baseUrl) return null

  // 确保基础路径以 / 结尾用于拼接子路径
  const baseHref = baseUrl.toString().endsWith('/') ? baseUrl.toString() : `${baseUrl.toString()}/`
  const segments = normalizeRemoteSegments(remotePathRaw)
  if (segments.length === 0) return null

  const encodedSegments = segments.map((seg) => encodeURIComponent(seg))
  const targetUrl = new URL(encodedSegments.join('/'), baseHref)
  if (isPrivateOrBlockedHost(targetUrl.hostname)) return null

  const parentDirUrls: URL[] = []
  for (let i = 1; i < encodedSegments.length; i++) {
    const dirUrl = new URL(`${encodedSegments.slice(0, i).join('/')}/`, baseHref)
    if (!isPrivateOrBlockedHost(dirUrl.hostname)) {
      parentDirUrls.push(dirUrl)
    }
  }

  return { baseUrl: new URL(baseHref), targetUrl, parentDirUrls }
}

/**
 * 安全的无状态 WebDAV 请求：
 * - 手动跟踪重定向并校验每一跳公网主机（防 SSRF）
 * - 跨主机重定向绝不透传 Authorization 头（防凭据泄露）
 */
async function safeWebDavFetch(
  initialUrl: URL,
  options: {
    method: string
    authHeader: string | null
    headers?: Record<string, string>
    body?: string
    timeoutMs?: number
  },
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? WEBDAV_TIMEOUT_MS)

  let currentUrl = initialUrl
  const initialOrigin = initialUrl.origin

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const headers = new Headers(options.headers)
      headers.set('User-Agent', 'itabs-webdav-client/1.0')
      if (options.authHeader && currentUrl.origin === initialOrigin) {
        headers.set('Authorization', options.authHeader)
      }

      const res = await fetch(currentUrl.toString(), {
        method: options.method,
        headers,
        body: options.body,
        redirect: 'manual',
        signal: controller.signal,
      })

      if (res.status === 301 || res.status === 302 || res.status === 303 || res.status === 307 || res.status === 308) {
        const location = res.headers.get('location')
        await res.body?.cancel().catch(() => undefined)
        if (!location) return res

        let nextUrl: URL
        try {
          nextUrl = new URL(location, currentUrl)
        } catch {
          return res
        }
        if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
          throw new Error('目标重定向协议不被允许')
        }
        if (isPrivateOrBlockedHost(nextUrl.hostname)) {
          throw new Error('目标重定向指向内网或受限地址，已拦截')
        }
        currentUrl = nextUrl
        continue
      }

      return res
    }
    throw new Error('WebDAV 服务器重定向次数过多')
  } finally {
    clearTimeout(timer)
  }
}

async function ensureParentDirectories(parentDirUrls: URL[], authHeader: string | null): Promise<void> {
  for (const dirUrl of parentDirUrls) {
    const res = await safeWebDavFetch(dirUrl, {
      method: 'MKCOL',
      authHeader,
    })
    await res.body?.cancel().catch(() => undefined)
    // 201 Created / 405 Method Not Allowed（已存在）/ 200 / 204 / 301 均视为目录可用
    if (res.status === 401 || res.status === 403) {
      throw new Error('WebDAV 认证失败或无目录创建权限，请检查用户名与应用密码')
    }
  }
}

function mapHttpStatusError(status: number, action: 'test' | 'push' | 'pull'): {
  code: 'AUTH_FAILED' | 'NOT_FOUND' | 'NETWORK_ERROR'
  message: string
} {
  if (status === 401 || status === 403) {
    return {
      code: 'AUTH_FAILED',
      message: 'WebDAV 认证失败或无访问权限，请检查用户名与应用密码（坚果云需使用应用专用密码）',
    }
  }
  if (status === 404) {
    if (action === 'pull') {
      return { code: 'NOT_FOUND', message: '远端尚未找到备份文件，请先点击「上传同步」' }
    }
    return { code: 'NOT_FOUND', message: 'WebDAV 路径不存在，请检查服务器地址（如坚果云需以 /dav/ 结尾）' }
  }
  if (status === 409) {
    return { code: 'NETWORK_ERROR', message: '远端父目录不存在或发生冲突，请检查远程备份路径' }
  }
  return { code: 'NETWORK_ERROR', message: `WebDAV 服务器返回异常状态 (${status})` }
}

export const webdavRoutes = new Hono<AppEnv>()

// 禁止任何边缘/浏览器缓存 WebDAV 代理响应
webdavRoutes.use('*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate')
})

/**
 * 测试 WebDAV 连接与鉴权，并顺带检测远端备份文件是否存在
 */
webdavRoutes.post('/test', async (c) => {
  const rawBody = await c.req.json().catch(() => null)
  const parsed = WebDavAuthRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ ok: false, code: 'INVALID_CONFIG', error: 'WebDAV 配置参数不完整' }, 400)
  }

  const urls = buildWebDavUrls(parsed.data.endpoint, parsed.data.remotePath)
  if (!urls) {
    return c.json(
      {
        ok: false,
        code: 'INVALID_CONFIG',
        error: '服务器地址无效或为内网地址；访问局域网 NAS 请关闭「站点代理转发」使用浏览器直连',
      },
      400,
    )
  }

  const authHeader = encodeBasicAuth(parsed.data.username, parsed.data.password)

  try {
    let checkRes = await safeWebDavFetch(urls.baseUrl, {
      method: 'PROPFIND',
      authHeader,
      headers: { Depth: '0' },
    })
    await checkRes.body?.cancel().catch(() => undefined)

    // 部分轻量 WebDAV 实现不支持 PROPFIND，回退 OPTIONS 探测
    if (checkRes.status === 405 || checkRes.status === 501) {
      checkRes = await safeWebDavFetch(urls.baseUrl, {
        method: 'OPTIONS',
        authHeader,
      })
      await checkRes.body?.cancel().catch(() => undefined)
    }

    if (checkRes.status < 200 || checkRes.status >= 300) {
      const mapped = mapHttpStatusError(checkRes.status, 'test')
      return c.json({ ok: false, code: mapped.code, error: mapped.message }, 200)
    }

    // 顺带探测目标备份文件是否存在（忽略探测失败）
    let remoteFileExists = false
    try {
      const headRes = await safeWebDavFetch(urls.targetUrl, {
        method: 'HEAD',
        authHeader,
        timeoutMs: 5000,
      })
      await headRes.body?.cancel().catch(() => undefined)
      remoteFileExists = headRes.status >= 200 && headRes.status < 300
    } catch {
      // 忽略
    }

    return c.json({
      ok: true,
      remoteFileExists,
      message: remoteFileExists
        ? 'WebDAV 连接成功，已检测到远端备份文件'
        : 'WebDAV 连接成功（远端尚无备份文件，可直接上传）',
    })
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? '连接 WebDAV 服务器超时，请检查网络或服务器地址'
        : err instanceof Error
          ? err.message
          : '无法连接到 WebDAV 服务器'
    return c.json({ ok: false, code: 'NETWORK_ERROR', error: msg }, 200)
  }
})

/**
 * 上传备份包到 WebDAV（必要时自动逐级 MKCOL 创建父目录）
 */
webdavRoutes.post('/push', async (c) => {
  const rawBody = await c.req.json().catch(() => null)
  const parsed = WebDavPushRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ ok: false, code: 'INVALID_CONFIG', error: '上传参数或备份数据结构不合法' }, 400)
  }

  const urls = buildWebDavUrls(parsed.data.endpoint, parsed.data.remotePath)
  if (!urls) {
    return c.json(
      {
        ok: false,
        code: 'INVALID_CONFIG',
        error: '服务器地址无效或为内网地址；访问局域网 NAS 请关闭「站点代理转发」使用浏览器直连',
      },
      400,
    )
  }

  const serialized = JSON.stringify(parsed.data.envelope, null, 2)
  const payloadBytes = new TextEncoder().encode(serialized).byteLength
  if (payloadBytes > MAX_WEBDAV_PAYLOAD_BYTES) {
    return c.json({ ok: false, code: 'INVALID_CONFIG', error: '备份数据超过 4MB 上限，请精简自定义图标后重试' }, 413)
  }

  const authHeader = encodeBasicAuth(parsed.data.username, parsed.data.password)

  try {
    let putRes = await safeWebDavFetch(urls.targetUrl, {
      method: 'PUT',
      authHeader,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: serialized,
    })
    await putRes.body?.cancel().catch(() => undefined)

    // 若父目录不存在（常见返回 409 Conflict 或 404），自动逐级 MKCOL 后重试 PUT
    if ((putRes.status === 409 || putRes.status === 404) && urls.parentDirUrls.length > 0) {
      await ensureParentDirectories(urls.parentDirUrls, authHeader)
      putRes = await safeWebDavFetch(urls.targetUrl, {
        method: 'PUT',
        authHeader,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: serialized,
      })
      await putRes.body?.cancel().catch(() => undefined)
    }

    if (putRes.status < 200 || putRes.status >= 300) {
      const mapped = mapHttpStatusError(putRes.status, 'push')
      return c.json({ ok: false, code: mapped.code, error: mapped.message }, 200)
    }

    return c.json({
      ok: true,
      syncedAt: Date.now(),
      etag: putRes.headers.get('etag') || undefined,
      message: '已成功同步上传至 WebDAV',
    })
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? '上传至 WebDAV 超时，请稍后重试'
        : err instanceof Error
          ? err.message
          : 'WebDAV 上传失败'
    return c.json({ ok: false, code: 'NETWORK_ERROR', error: msg }, 200)
  }
})

/**
 * 从 WebDAV 拉取备份包
 */
webdavRoutes.post('/pull', async (c) => {
  const rawBody = await c.req.json().catch(() => null)
  const parsed = WebDavAuthRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ ok: false, code: 'INVALID_CONFIG', error: 'WebDAV 配置参数不完整' }, 400)
  }

  const urls = buildWebDavUrls(parsed.data.endpoint, parsed.data.remotePath)
  if (!urls) {
    return c.json(
      {
        ok: false,
        code: 'INVALID_CONFIG',
        error: '服务器地址无效或为内网地址；访问局域网 NAS 请关闭「站点代理转发」使用浏览器直连',
      },
      400,
    )
  }

  const authHeader = encodeBasicAuth(parsed.data.username, parsed.data.password)

  try {
    const getRes = await safeWebDavFetch(urls.targetUrl, {
      method: 'GET',
      authHeader,
      headers: { Accept: 'application/json, text/plain, */*' },
    })

    if (getRes.status < 200 || getRes.status >= 300) {
      await getRes.body?.cancel().catch(() => undefined)
      const mapped = mapHttpStatusError(getRes.status, 'pull')
      return c.json({ ok: false, code: mapped.code, error: mapped.message }, 200)
    }

    const bytes = await readLimitedBytes(getRes, MAX_WEBDAV_PAYLOAD_BYTES, false)
    if (!bytes) {
      return c.json({ ok: false, code: 'NETWORK_ERROR', error: '远端备份文件超过 4MB 上限或读取中断' }, 200)
    }

    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      return c.json({ ok: false, code: 'NETWORK_ERROR', error: '远端文件不是合法的 JSON 备份格式' }, 200)
    }

    const envelopeParsed = ItabBackupEnvelopeSchema.safeParse(json)
    if (envelopeParsed.success) {
      return c.json({
        ok: true,
        data: envelopeParsed.data,
        etag: getRes.headers.get('etag') || undefined,
        syncedAt: Date.now(),
        message: '已从 WebDAV 拉取最新备份',
      })
    }

    // 兼容远端保存的是旧版纯 WorkspacePayload JSON
    const legacyParsed = WorkspacePayloadSchema.safeParse(json)
    if (legacyParsed.success) {
      return c.json({
        ok: true,
        data: {
          format: 'itabs-backup' as const,
          version: 1,
          exportedAt: Date.now(),
          modules: ['links', 'widgets', 'settings', 'searchEngines'] as const,
          data: {
            groups: legacyParsed.data.groups,
            settings: legacyParsed.data.settings,
            searchEngines: legacyParsed.data.searchEngines,
            selectedEngineId: legacyParsed.data.selectedEngineId,
          },
        },
        etag: getRes.headers.get('etag') || undefined,
        syncedAt: Date.now(),
        message: '已从 WebDAV 拉取备份数据',
      })
    }

    return c.json({ ok: false, code: 'NETWORK_ERROR', error: '远端文件内容与 itabs 备份格式不匹配' }, 200)
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? '从 WebDAV 拉取超时，请稍后重试'
        : err instanceof Error
          ? err.message
          : 'WebDAV 拉取失败'
    return c.json({ ok: false, code: 'NETWORK_ERROR', error: msg }, 200)
  }
})
