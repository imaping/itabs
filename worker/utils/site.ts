export const MAX_HTML_BYTES = 64 * 1024

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost') ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('::ffff:')
  ) {
    return true
  }

  // IPv4 私有网段、环回与链路本地地址拦截（防 SSRF）
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower)
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])]
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true
    }
  }
  return false
}

export function parsePublicHttpUrl(raw: string): URL | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(normalized)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (isPrivateOrBlockedHost(url.hostname)) return null
    return url
  } catch {
    return null
  }
}

/**
 * 安全的 HTTP GET 抓取：手动跟踪重定向，每一跳都校验目标主机，防止 302 SSRF 绕过
 */
export async function safeFetch(
  initialUrl: string,
  options?: {
    timeoutMs?: number
    headers?: Record<string, string>
    maxRedirects?: number
  },
): Promise<{ response: Response; finalUrl: URL } | null> {
  const timeoutMs = options?.timeoutMs ?? 4000
  const maxRedirects = options?.maxRedirects ?? 4

  let currentUrl = parsePublicHttpUrl(initialUrl)
  if (!currentUrl) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          ...options?.headers,
        },
      })

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location')
        // 消费/取消中间重定向响应体，避免连接泄漏
        if (res.body) {
          try {
            await res.body.cancel()
          } catch {
            // 忽略取消流错误
          }
        }
        if (!location) return null
        let nextUrl: URL
        try {
          nextUrl = new URL(location, currentUrl)
        } catch {
          return null
        }
        if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') return null
        if (isPrivateOrBlockedHost(nextUrl.hostname)) return null
        currentUrl = nextUrl
        continue
      }

      return { response: res, finalUrl: currentUrl }
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 流式限量读取字节，防止大文件 OOM；超出上限时主动 cancel 流并返回 null
 */
export async function readLimitedBytes(
  response: Response,
  maxBytes: number,
  allowTruncate = false,
): Promise<Uint8Array | null> {
  const contentLengthHeader = response.headers.get('content-length')
  if (!allowTruncate && contentLengthHeader) {
    const declared = Number(contentLengthHeader)
    if (Number.isFinite(declared) && declared > maxBytes) {
      try {
        await response.body?.cancel()
      } catch {
        // 忽略
      }
      return null
    }
  }

  if (!response.body) return new Uint8Array(0)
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
        const remaining = maxBytes - total
        if (remaining > 0) {
          chunks.push(value.slice(0, remaining))
          total += remaining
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

export async function readLimitedText(response: Response, maxBytes = MAX_HTML_BYTES): Promise<string> {
  const bytes = await readLimitedBytes(response, maxBytes, true)
  if (!bytes || bytes.byteLength === 0) return ''
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractTitle(html: string): string | undefined {
  const ogMatch =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i.exec(html)
  if (ogMatch?.[1]) return decodeHtmlEntities(ogMatch[1])

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (titleMatch?.[1]) return decodeHtmlEntities(titleMatch[1])
  return undefined
}

export function extractDescription(html: string): string | undefined {
  const descMatch =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i.exec(html)
  if (descMatch?.[1]) return decodeHtmlEntities(descMatch[1]).slice(0, 120)
  return undefined
}

function parseIconSizeScore(sizesAttr?: string): number {
  if (!sizesAttr) return 0
  const lower = sizesAttr.toLowerCase()
  if (lower === 'any') return 60
  const match = /(\d{2,4})x(\d{2,4})/i.exec(lower)
  if (!match) return 0
  const size = Math.min(Number(match[1]), Number(match[2]))
  if (size >= 120 && size <= 256) return 55
  if (size >= 64 && size < 120) return 45
  if (size > 256) return 40
  if (size >= 32) return 25
  return 10
}

/**
 * 从 HTML 提取并按清晰度/优先级排序的候选图标列表（已过滤私网与非法地址）
 */
export function extractFaviconCandidates(html: string, baseUrl: URL): string[] {
  const linkRegex = /<link\b[^>]*>/gi
  const scored: Array<{ url: string; score: number }> = []
  const seen = new Set<string>()

  for (const match of html.matchAll(linkRegex)) {
    const tag = match[0]
    const relMatch = /\brel=["']([^"']+)["']/i.exec(tag)
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag)
    if (!relMatch || !hrefMatch) continue

    const rel = relMatch[1].toLowerCase()
    if (!rel.includes('icon') || rel.includes('mask-icon')) continue

    const rawHref = decodeHtmlEntities(hrefMatch[1]).trim()
    if (!rawHref || rawHref.startsWith('data:')) continue

    let resolved: URL
    try {
      resolved = new URL(rawHref, baseUrl)
    } catch {
      continue
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue
    if (isPrivateOrBlockedHost(resolved.hostname)) continue

    const urlStr = resolved.toString()
    if (seen.has(urlStr)) continue
    seen.add(urlStr)

    const typeMatch = /\btype=["']([^"']+)["']/i.exec(tag)
    const sizesMatch = /\bsizes=["']([^"']+)["']/i.exec(tag)
    const type = typeMatch?.[1]?.toLowerCase() || ''
    const pathnameLower = resolved.pathname.toLowerCase()

    let score = 10
    const sizeScore = parseIconSizeScore(sizesMatch?.[1])
    if (rel.includes('apple-touch-icon')) {
      // 优先选择专门为桌面/主屏幕设计的 apple-touch-icon（自带安全留白与完整底色）
      score = 140 + sizeScore
    } else if ((pathnameLower.endsWith('.png') || pathnameLower.endsWith('.webp')) && sizeScore >= 40) {
      score = 105 + sizeScore
    } else if (type.includes('svg') || pathnameLower.endsWith('.svg')) {
      score = 95
    } else if (pathnameLower.endsWith('.png') || pathnameLower.endsWith('.webp')) {
      score = 70 + sizeScore
    } else if (rel.includes('shortcut')) {
      score = 30
    } else {
      score = 40 + sizeScore
    }

    scored.push({ url: urlStr, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.map((item) => item.url)
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
