import { ICON_BG_PALETTE } from '@shared/presets'
import type { LinkItem } from '@shared/schema'

export interface ParsedBookmarkGroup {
  name: string
  links: LinkItem[]
}

function pickColorByTitle(title: string): string {
  let hash = 0
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0
  }
  return ICON_BG_PALETTE[hash % ICON_BG_PALETTE.length]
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

    let originFavicon: string | undefined
    try {
      originFavicon = `${new URL(url).origin}/favicon.ico`
    } catch {
      return
    }

    const validDataIcon = iconAttr && iconAttr.startsWith('data:image/') && iconAttr.length < 40000
      ? iconAttr
      : undefined

    list.push({
      id: `bm-${crypto.randomUUID().slice(0, 8)}`,
      type: 'link',
      title: title.trim().slice(0, 60) || new URL(url).hostname,
      url,
      size: '1x1',
      icon: {
        mode: 'favicon',
        src: validDataIcon || originFavicon,
        text: makeShortText(title || new URL(url).hostname),
        bgColor: pickColorByTitle(title || url),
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
