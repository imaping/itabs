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
 * 从 HTML 提取并按清晰度/优先级排序的候选图标列表
 */
export function extractFaviconCandidates(
  html: string,
  baseUrl: URL,
  options?: { isHostBlocked?: (hostname: string) => boolean },
): string[] {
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
    if (options?.isHostBlocked?.(resolved.hostname)) continue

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

/**
 * 校验并嗅探图片真实 MIME 类型，明确拦截 HTML / JSON / JS / CSS 等错误回包
 */
export function sniffImageContentType(
  bytes: Uint8Array,
  headerType: string,
  urlPath: string,
): string | null {
  const mime = headerType.split(';')[0].trim().toLowerCase()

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
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  ) {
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

/**
 * 将 Simple Icons 24x24 原始矢量 SVG 包装为带 19% 四周安全留白的标准 100x100 品牌图标 SVG 文本
 */
export function wrapBrandSvgTextWithPadding(rawSvg: string, fgColor: string): string | null {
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

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(${offsetX} ${offsetY}) scale(${scale})" fill="${safeColor}">${inner}</g></svg>`
}

export function buildFallbackFaviconProviderUrls(hostname: string): string[] {
  const encoded = encodeURIComponent(hostname)
  return [
    `https://icons.duckduckgo.com/ip3/${encoded}.ico`,
    // Google s2/favicons 在找不到图标时会返回 HTTP 404（带默认小地球），调用方检查 res.ok 会自动跳过
    `https://www.google.com/s2/favicons?domain=${encoded}&sz=128`,
    `https://favicon.im/${encoded}?larger=true`,
  ]
}
