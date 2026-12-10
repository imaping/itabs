import {
  ItabBackupEnvelopeSchema,
  WebDavConfigSchema,
  WorkspacePayloadSchema,
  type ItabBackupEnvelope,
  type WebDavConfig,
} from '@shared/schema'
import { api, ApiError } from '@/utils/api'
import { isExtensionRuntime } from '@/utils/extension'
import type { SyncAdapter, SyncErrorCode, SyncOperationResult } from './types'

const WEBDAV_CONFIG_STORAGE_KEY = 'itabs_webdav_config_v1'

export const DEFAULT_WEBDAV_CONFIG: WebDavConfig = {
  enabled: false,
  endpoint: '',
  username: '',
  password: '',
  remotePath: '/itabs/workspace.itabdata',
  useProxy: true,
  autoSync: false,
  lastSyncAt: null,
}

export function loadWebDavConfig(): WebDavConfig {
  try {
    const raw = localStorage.getItem(WEBDAV_CONFIG_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_WEBDAV_CONFIG }
    const parsed = WebDavConfigSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : { ...DEFAULT_WEBDAV_CONFIG }
  } catch {
    return { ...DEFAULT_WEBDAV_CONFIG }
  }
}

export function saveWebDavConfig(config: WebDavConfig): WebDavConfig {
  const parsed = WebDavConfigSchema.safeParse(config)
  const safe = parsed.success ? parsed.data : { ...DEFAULT_WEBDAV_CONFIG }
  try {
    localStorage.setItem(WEBDAV_CONFIG_STORAGE_KEY, JSON.stringify(safe))
  } catch {
    // 忽略配额异常
  }
  return safe
}

export function clearWebDavConfig(): WebDavConfig {
  try {
    localStorage.removeItem(WEBDAV_CONFIG_STORAGE_KEY)
  } catch {
    // 忽略异常
  }
  return { ...DEFAULT_WEBDAV_CONFIG }
}

function normalizeRemoteSegments(rawPath: string): string[] {
  return rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s !== '.' && s !== '..')
}

function buildDirectWebDavUrls(config: WebDavConfig): {
  baseUrl: string
  targetUrl: string
  parentDirUrls: string[]
} | null {
  const rawBase = config.endpoint.trim()
  if (!rawBase) return null

  let parsedBase: URL
  try {
    parsedBase = new URL(rawBase)
    if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') return null
  } catch {
    return null
  }

  const baseHref = parsedBase.toString().endsWith('/') ? parsedBase.toString() : `${parsedBase.toString()}/`
  const segments = normalizeRemoteSegments(config.remotePath || '/itabs/workspace.itabdata')
  if (segments.length === 0) return null

  const encoded = segments.map((s) => encodeURIComponent(s))
  const targetUrl = new URL(encoded.join('/'), baseHref).toString()
  const parentDirUrls: string[] = []
  for (let i = 1; i < encoded.length; i++) {
    parentDirUrls.push(new URL(`${encoded.slice(0, i).join('/')}/`, baseHref).toString())
  }

  return { baseUrl: baseHref, targetUrl, parentDirUrls }
}

export function buildWebDavTargetUrl(config: WebDavConfig): string | null {
  return buildDirectWebDavUrls(config)?.targetUrl ?? null
}

function validateWebDavConfig(config: WebDavConfig): string | null {
  if (!config.endpoint.trim()) {
    return '请先填写 WebDAV 服务器地址（例如坚果云、Alist 或自建 NAS）'
  }
  if (!buildDirectWebDavUrls(config)) {
    return 'WebDAV 服务器地址或远程文件路径格式不正确，地址需以 http:// 或 https:// 开头'
  }
  if (!config.remotePath.trim()) {
    return '请填写远程备份文件路径'
  }
  return null
}

function encodeBasicAuth(username: string, password: string): string | null {
  if (!username && !password) return null
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return `Basic ${btoa(binary)}`
}

function buildAuthHeaders(config: WebDavConfig, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = { ...extra }
  const auth = encodeBasicAuth(config.username, config.password)
  if (auth) headers.Authorization = auth
  return headers
}

function mapDirectStatus(status: number, action: 'test' | 'push' | 'pull'): {
  code: SyncErrorCode
  message: string
} {
  if (status === 401 || status === 403) {
    return {
      code: 'AUTH_FAILED',
      message: 'WebDAV 认证失败或无访问权限，请检查用户名与应用密码',
    }
  }
  if (status === 404) {
    return {
      code: 'NOT_FOUND',
      message:
        action === 'pull'
          ? '远端尚未找到备份文件，请先点击「上传同步」'
          : 'WebDAV 路径不存在，请检查服务器地址',
    }
  }
  return { code: 'NETWORK_ERROR', message: `WebDAV 服务器返回异常状态 (${status})` }
}

function formatDirectNetworkError(err: unknown): string {
  if (err instanceof TypeError) {
    if (isExtensionRuntime()) {
      return 'WebDAV 连接失败，请检查服务器地址、网络连通性或 HTTPS 证书状态'
    }
    return '浏览器直连失败（可能是目标服务器未开启 CORS 跨域或网络不可达），建议开启「站点代理转发」'
  }
  return err instanceof Error ? err.message : '浏览器直连 WebDAV 失败'
}

function parseEnvelopeFromUnknown(json: unknown): ItabBackupEnvelope | null {
  const env = ItabBackupEnvelopeSchema.safeParse(json)
  if (env.success) return env.data

  const legacy = WorkspacePayloadSchema.safeParse(json)
  if (legacy.success) {
    return {
      format: 'itabs-backup',
      version: 1,
      exportedAt: Date.now(),
      modules: ['links', 'widgets', 'settings', 'searchEngines'],
      data: {
        groups: legacy.data.groups,
        settings: legacy.data.settings,
        searchEngines: legacy.data.searchEngines,
        selectedEngineId: legacy.data.selectedEngineId,
      },
    }
  }
  return null
}

function buildProxyAuthPayload(config: WebDavConfig) {
  return {
    endpoint: config.endpoint.trim(),
    username: config.username.trim(),
    password: config.password,
    remotePath: config.remotePath.trim() || '/itabs/workspace.itabdata',
  }
}

function formatProxyError(err: unknown, fallback: string): SyncOperationResult<never> {
  if (err instanceof ApiError) {
    const code = typeof err.data.code === 'string' ? (err.data.code as SyncErrorCode) : 'NETWORK_ERROR'
    return { ok: false, code, message: err.message }
  }
  return {
    ok: false,
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : fallback,
  }
}

/**
 * WebDAV 双模式同步适配器：
 * - useProxy = true（默认）：经由同源无状态 Worker 转发，开箱兼容坚果云等无 CORS 的公网 WebDAV，不存凭据与数据；
 * - useProxy = false：浏览器直连目标 WebDAV，适合局域网 NAS 或已配置 CORS 的 Alist/Nginx 服务。
 */
export const webDavSyncAdapter: SyncAdapter<WebDavConfig> = {
  id: 'webdav',
  label: 'WebDAV 云同步',
  isReady: true,

  loadConfig: loadWebDavConfig,
  saveConfig: (config) => {
    saveWebDavConfig(config)
  },
  validateConfig: validateWebDavConfig,

  async testConnection(config): Promise<SyncOperationResult> {
    const err = validateWebDavConfig(config)
    if (err) return { ok: false, code: 'INVALID_CONFIG', message: err }

    if (config.useProxy && !isExtensionRuntime()) {
      try {
        const res = await api.webdavTest(buildProxyAuthPayload(config))
        if (!res.ok) {
          return {
            ok: false,
            code: res.code ?? 'NETWORK_ERROR',
            message: res.error || 'WebDAV 连接测试失败',
          }
        }
        return {
          ok: true,
          remoteFileExists: res.remoteFileExists,
          message: res.message || 'WebDAV 连接成功',
        }
      } catch (e) {
        return formatProxyError(e, 'WebDAV 连接测试失败')
      }
    }

    // 浏览器直连模式
    const urls = buildDirectWebDavUrls(config)!
    try {
      let res = await fetch(urls.baseUrl, {
        method: 'PROPFIND',
        headers: buildAuthHeaders(config, { Depth: '0' }),
      })
      if (res.status === 405 || res.status === 501) {
        res = await fetch(urls.baseUrl, {
          method: 'OPTIONS',
          headers: buildAuthHeaders(config),
        })
      }
      if (!res.ok) {
        const mapped = mapDirectStatus(res.status, 'test')
        return { ok: false, code: mapped.code, message: mapped.message }
      }

      let remoteFileExists = false
      try {
        const headRes = await fetch(urls.targetUrl, {
          method: 'HEAD',
          headers: buildAuthHeaders(config),
        })
        remoteFileExists = headRes.ok
      } catch {
        // 忽略探测异常
      }

      return {
        ok: true,
        remoteFileExists,
        message: remoteFileExists
          ? 'WebDAV 直连成功，已检测到远端备份文件'
          : 'WebDAV 直连成功（远端尚无备份文件，可直接上传）',
      }
    } catch (e) {
      return { ok: false, code: 'NETWORK_ERROR', message: formatDirectNetworkError(e) }
    }
  },

  async push(config, envelope: ItabBackupEnvelope): Promise<SyncOperationResult> {
    const err = validateWebDavConfig(config)
    if (err) return { ok: false, code: 'INVALID_CONFIG', message: err }

    if (config.useProxy && !isExtensionRuntime()) {
      try {
        const res = await api.webdavPush({
          ...buildProxyAuthPayload(config),
          envelope,
        })
        if (!res.ok) {
          return {
            ok: false,
            code: res.code ?? 'NETWORK_ERROR',
            message: res.error || 'WebDAV 上传失败',
          }
        }
        return {
          ok: true,
          syncedAt: res.syncedAt ?? Date.now(),
          message: res.message || '已成功同步上传至 WebDAV',
        }
      } catch (e) {
        return formatProxyError(e, 'WebDAV 上传失败')
      }
    }

    // 浏览器直连模式
    const urls = buildDirectWebDavUrls(config)!
    const body = JSON.stringify(envelope, null, 2)
    try {
      let res = await fetch(urls.targetUrl, {
        method: 'PUT',
        headers: buildAuthHeaders(config, { 'Content-Type': 'application/json; charset=utf-8' }),
        body,
      })

      if ((res.status === 409 || res.status === 404) && urls.parentDirUrls.length > 0) {
        for (const dirUrl of urls.parentDirUrls) {
          const mkRes = await fetch(dirUrl, {
            method: 'MKCOL',
            headers: buildAuthHeaders(config),
          })
          if (mkRes.status === 401 || mkRes.status === 403) {
            const mapped = mapDirectStatus(mkRes.status, 'push')
            return { ok: false, code: mapped.code, message: mapped.message }
          }
        }
        res = await fetch(urls.targetUrl, {
          method: 'PUT',
          headers: buildAuthHeaders(config, { 'Content-Type': 'application/json; charset=utf-8' }),
          body,
        })
      }

      if (!res.ok) {
        const mapped = mapDirectStatus(res.status, 'push')
        return { ok: false, code: mapped.code, message: mapped.message }
      }

      return {
        ok: true,
        syncedAt: Date.now(),
        message: '已直连同步上传至 WebDAV',
      }
    } catch (e) {
      return { ok: false, code: 'NETWORK_ERROR', message: formatDirectNetworkError(e) }
    }
  },

  async pull(config): Promise<SyncOperationResult<ItabBackupEnvelope>> {
    const err = validateWebDavConfig(config)
    if (err) return { ok: false, code: 'INVALID_CONFIG', message: err }

    if (config.useProxy && !isExtensionRuntime()) {
      try {
        const res = await api.webdavPull(buildProxyAuthPayload(config))
        if (!res.ok || !res.data) {
          return {
            ok: false,
            code: res.code ?? 'NETWORK_ERROR',
            message: res.error || 'WebDAV 拉取失败',
          }
        }
        const normalized = parseEnvelopeFromUnknown(res.data)
        if (!normalized) {
          return { ok: false, code: 'NETWORK_ERROR', message: '远端备份文件格式无效' }
        }
        return {
          ok: true,
          data: normalized,
          syncedAt: res.syncedAt ?? Date.now(),
          message: res.message || '已从 WebDAV 拉取并恢复备份',
        }
      } catch (e) {
        return formatProxyError(e, 'WebDAV 拉取失败')
      }
    }

    // 浏览器直连模式
    const urls = buildDirectWebDavUrls(config)!
    try {
      const res = await fetch(urls.targetUrl, {
        method: 'GET',
        headers: buildAuthHeaders(config, { Accept: 'application/json, text/plain, */*' }),
      })
      if (!res.ok) {
        const mapped = mapDirectStatus(res.status, 'pull')
        return { ok: false, code: mapped.code, message: mapped.message }
      }

      const json = await res.json().catch(() => null)
      const normalized = parseEnvelopeFromUnknown(json)
      if (!normalized) {
        return { ok: false, code: 'NETWORK_ERROR', message: '远端备份文件格式不匹配' }
      }

      return {
        ok: true,
        data: normalized,
        syncedAt: Date.now(),
        message: '已从 WebDAV 直连拉取并恢复备份',
      }
    } catch (e) {
      return { ok: false, code: 'NETWORK_ERROR', message: formatDirectNetworkError(e) }
    }
  },
}
