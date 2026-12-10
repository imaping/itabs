import { Hono } from 'hono'
import { findBrandByHostname } from '@shared/brands'
import { buildIconProxyUrl } from '@shared/icon'
import type { SiteMetaResult } from '@shared/schema'
import type { AppEnv } from '../types'
import { edgeCacheGetJson, edgeCachePutJson } from '../utils/edgeCache'
import {
  MAX_HTML_BYTES,
  extractDescription,
  extractFaviconCandidates,
  extractTitle,
  parsePublicHttpUrl,
  readLimitedText,
  safeFetch,
} from '../utils/site'
import { purgeIconEdgeCache, putIconEdgeCache, resolveSiteIcon } from './icon'

const META_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 天

export const metaRoutes = new Hono<AppEnv>()

metaRoutes.get('/fetch', async (c) => {
  const rawUrl = c.req.query('url')?.trim()
  if (!rawUrl) {
    return c.json({ error: '缺少 url 参数' }, 400)
  }

  const targetUrl = parsePublicHttpUrl(rawUrl)
  if (!targetUrl) {
    return c.json({ error: '网址格式不正确或不允许访问内网地址' }, 400)
  }

  const wantRefresh = c.req.query('refresh') === '1'
  const cacheKey = `meta:v4:${targetUrl.origin}${targetUrl.pathname}`

  if (!wantRefresh) {
    const cached = await edgeCacheGetJson<SiteMetaResult>(cacheKey)
    if (cached) {
      return c.json(cached)
    }
  }

  const brand = findBrandByHostname(targetUrl.hostname)
  const isRootPath = targetUrl.pathname === '/' || targetUrl.pathname === ''

  const fallbackTitle = brand?.name || targetUrl.hostname.replace(/^www\./, '')
  let title = fallbackTitle
  let description: string | undefined = brand?.description
  let htmlCandidates: string[] = []
  let resolvedSiteUrl = targetUrl

  // 命中品牌库首页时直接复用规范品牌信息，无需等待目标网页 HTML（对标 iTab /website/info）
  if (!brand || !isRootPath) {
    const fetched = await safeFetch(targetUrl.toString(), {
      timeoutMs: 4000,
      headers: {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    })

    if (fetched) {
      const { response, finalUrl } = fetched
      resolvedSiteUrl = finalUrl
      const contentType = response.headers.get('content-type') || ''
      if (response.ok && contentType.includes('text/html')) {
        const html = await readLimitedText(response, MAX_HTML_BYTES)
        title = extractTitle(html) || fallbackTitle
        description = extractDescription(html) || description
        htmlCandidates = extractFaviconCandidates(html, finalUrl)
      } else {
        await response.body?.cancel().catch(() => undefined)
      }
    }
  }

  // 同步预热品牌矢量图标或目标站高清图标到 Edge Cache
  const iconResult = await resolveSiteIcon(targetUrl, {
    htmlCandidates: htmlCandidates.length > 0 ? htmlCandidates : undefined,
    refresh: wantRefresh,
  })

  if (wantRefresh) {
    await purgeIconEdgeCache(c.req.url, iconResult.cacheHash)
  }

  if (iconResult.asset) {
    await putIconEdgeCache(
      c.req.url,
      iconResult.cacheHash,
      iconResult.asset,
      iconResult.fromCache === 'brand' ? 'BRAND' : 'ORIGIN',
    )
  }

  const proxyFavicon = iconResult.asset
    ? buildIconProxyUrl(targetUrl.origin, wantRefresh ? { version: Date.now() } : undefined)
    : undefined

  // 仅当实际命中了品牌矢量图时返回品牌推荐底色，其余默认白底
  const recommendedBgColor =
    iconResult.asset && brand && iconResult.fromCache === 'brand'
      ? brand.bgColor
      : iconResult.asset
        ? '#ffffff'
        : undefined

  const result: SiteMetaResult = {
    url: resolvedSiteUrl.toString(),
    title,
    description,
    favicon: proxyFavicon,
    bgColor: recommendedBgColor,
  }

  await edgeCachePutJson(cacheKey, result, META_CACHE_TTL_SECONDS)

  return c.json(result)
})
