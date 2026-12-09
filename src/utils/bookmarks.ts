import { findBrandByUrl } from '@shared/brands'
import { buildIconProxyUrl } from '@shared/icon'
import type { LinkItem } from '@shared/schema'

export interface ParsedBookmarkGroup {
  name: string
  links: LinkItem[]
}

function makeShortText(title: string): string {
  const clean = title.trim()
  if (!clean) return 'W'
  if (/^[\u4e00-\u9fa5]/.test(clean)) return clean.slice(0, 2)
  return clean.slice(0, 3).toUpperCase()
}

/**
 * 解析浏览器导出的 Netscape Bookmark HTML 文件
 */
export function parseBookmarksHtml(htmlText: string): ParsedBookmarkGroup[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(htmlText, 'text/html')

  const groupMap = new Map<string, LinkItem[]>()

  function addLink(groupName: string, title: string, url: string, iconAttr?: string) {
    if (!/^https?:\/\//i.test(url)) return
    const normalizedGroup = groupName.trim() || '导入书签'
    const list = groupMap.get(normalizedGroup) ?? []

    const proxyFavicon = buildIconProxyUrl(url)
    if (!proxyFavicon) return

    // Schema 限制 src <= 2048，仅保留极小内联图标；其余统一走服务端代理并自动落入 R2 缓存
    const validDataIcon =
      iconAttr && iconAttr.startsWith('data:image/') && iconAttr.length <= 1800
        ? iconAttr
        : undefined

    let fallbackHost = url
    try {
      fallbackHost = new URL(url).hostname
    } catch {
      return
    }

    list.push({
      id: `bm-${crypto.randomUUID().slice(0, 8)}`,
      type: 'link',
      title: title.trim().slice(0, 60) || fallbackHost,
      url,
      size: '1x1',
      icon: {
        mode: 'favicon',
        src: validDataIcon || proxyFavicon,
        text: makeShortText(title || fallbackHost),
        bgColor: findBrandByUrl(url)?.bgColor || '#ffffff',
        textColor: '#ffffff',
      },
    })
    groupMap.set(normalizedGroup, list)
  }

  function walkDl(dl: Element, folderName: string) {
    const children = Array.from(dl.children)
    for (let i = 0; i < children.length; i++) {
      const node = children[i]
      if (node.tagName === 'DT') {
        const h3 = node.querySelector(':scope > h3')
        const nestedDl = node.querySelector(':scope > dl')
        const anchor = node.querySelector(':scope > a')

        if (h3) {
          const nextName = h3.textContent?.trim() || folderName
          if (nestedDl) {
            walkDl(nestedDl, nextName)
          } else if (children[i + 1]?.tagName === 'DL') {
            walkDl(children[i + 1], nextName)
          }
        } else if (anchor) {
          const href = anchor.getAttribute('href') || ''
          const text = anchor.textContent || ''
          const icon = anchor.getAttribute('icon') || undefined
          addLink(folderName, text, href, icon)
        }
      } else if (node.tagName === 'DL') {
        walkDl(node, folderName)
      }
    }
  }

  const rootDl = doc.querySelector('dl')
  if (rootDl) {
    walkDl(rootDl, '导入书签')
  } else {
    const anchors = Array.from(doc.querySelectorAll('a[href]'))
    for (const a of anchors) {
      addLink('导入书签', a.textContent || '', a.getAttribute('href') || '', a.getAttribute('icon') || undefined)
    }
  }

  return Array.from(groupMap.entries())
    .filter(([, links]) => links.length > 0)
    .map(([name, links]) => ({ name, links }))
}
