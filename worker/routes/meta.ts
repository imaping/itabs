import { Hono } from 'hono'
import type { SiteMetaResult } from '@shared/schema'
import { requireAuth } from '../middleware/auth'
import type { AppEnv } from '../types'

const META_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 天
const MAX_HTML_BYTES = 64 * 1024

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost') ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80')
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

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function extractTitle(html: string): string | undefined {
  const ogMatch = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html)
  if (ogMatch?.[1]) return decodeHtmlEntities(ogMatch[1])

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (titleMatch?.[1]) return decodeHtmlEntities(titleMatch[1])
  return undefined
}

function extractDescription(html: string): string | undefined {
  const descMatch =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i.exec(html)
  if (descMatch?.[1]) return decodeHtmlEntities(descMatch[1]).slice(0, 120)
  return undefined
}

function extractFavicon(html: string, baseUrl: URL): string {
  const linkRegex = /<link\b[^>]*>/gi
  let bestHref: string | undefined
  let bestScore = -1

  for (const match of html.matchAll(linkRegex)) {
    const tag = match[0]
    const relMatch = /\brel=["']([^"']+)["']/i.exec(tag)
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag)
    if (!relMatch || !hrefMatch) continue

    const rel = relMatch[1].toLowerCase()
    if (!rel.includes('icon')) continue

    let score = 1
    if (rel.includes('apple-touch-icon')) score = 4
    else if (hrefMatch[1].toLowerCase().includes('.svg')) score = 3
    else if (rel.includes('shortcut')) score = 2

    if (score > bestScore) {
      bestScore = score
      bestHref = hrefMatch[1].trim()
    }
  }

  if (bestHref) {
    try {
      return new URL(bestHref, baseUrl).toString()
    } catch {
      // 忽略非法相对链接，使用默认 favicon.ico
    }
  }

  return `${baseUrl.origin}/favicon.ico`
}

async function readLimitedText(response: Response): Promise<string> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  while (total < MAX_HTML_BYTES) {
    const { done, value } = await reader.read()
    if (done || !value) break
    const remaining = MAX_HTML_BYTES - total
    chunks.push(value.byteLength > remaining ? value.slice(0, remaining) : value)
    total += value.byteLength
  }

  try {
    await reader.cancel()
  } catch {
    // 忽略取消流时的非致命错误
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged)
}

export const metaRoutes = new Hono<AppEnv>()

metaRoutes.get('/fetch', requireAuth, async (c) => {
  const rawUrl = c.req.query('url')?.trim()
  if (!rawUrl) {
    return c.json({ error: '缺少 url 参数' }, 400)
  }

  const normalizedInput = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
  let targetUrl: URL
  try {
    targetUrl = new URL(normalizedInput)
  } catch {
    return c.json({ error: '网址格式不正确' }, 400)
  }

  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return c.json({ error: '仅支持 http/https 协议' }, 400)
  }
  if (isPrivateOrBlockedHost(targetUrl.hostname)) {
    return c.json({ error: '不允许抓取内网或本机地址' }, 400)
  }

  const cacheKey = `meta:${targetUrl.origin}${targetUrl.pathname}`
  const cached = await c.env.CACHE.get<SiteMetaResult>(cacheKey, 'json')
  if (cached) {
    return c.json(cached)
  }

  const fallback: SiteMetaResult = {
    url: targetUrl.toString(),
    title: targetUrl.hostname.replace(/^www\./, ''),
    favicon: `${targetUrl.origin}/favicon.ico`,
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)

  try {
    const res = await fetch(targetUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MyTabMetaFetcher/1.0)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    })

    const contentType = res.headers.get('content-type') || ''
    if (!res.ok || !contentType.includes('text/html')) {
      return c.json(fallback)
    }

    const html = await readLimitedText(res)
    const finalUrl = new URL(res.url || targetUrl.toString())
    const result: SiteMetaResult = {
      url: targetUrl.toString(),
      title: extractTitle(html) || fallback.title,
      description: extractDescription(html),
      favicon: extractFavicon(html, finalUrl),
    }

    await c.env.CACHE.put(cacheKey, JSON.stringify(result), {
      expirationTtl: META_CACHE_TTL_SECONDS,
    })

    return c.json(result)
  } catch {
    return c.json(fallback)
  } finally {
    clearTimeout(timer)
  }
})
