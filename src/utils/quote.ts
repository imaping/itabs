import { FALLBACK_QUOTE } from '@shared/presets'

export interface QuoteItem {
  text: string
  author: string
}

const QUOTE_CACHE_KEY = 'mytab_last_quote_v1'
const YIYAN_ENDPOINT = 'https://base.itab.link/yiyan/random?lang=cn'

interface YiyanResponse {
  code?: number
  data?: {
    hitokoto?: string
    from?: string
  }
}

export function loadCachedQuote(): QuoteItem {
  try {
    const raw = localStorage.getItem(QUOTE_CACHE_KEY)
    if (!raw) return { ...FALLBACK_QUOTE }
    const parsed = JSON.parse(raw) as Partial<QuoteItem>
    if (typeof parsed.text === 'string' && parsed.text.trim()) {
      return {
        text: parsed.text.trim(),
        author: typeof parsed.author === 'string' ? parsed.author.trim() : '',
      }
    }
  } catch {
    // 忽略本地缓存异常
  }
  return { ...FALLBACK_QUOTE }
}

export async function fetchRandomQuote(): Promise<QuoteItem | null> {
  try {
    const res = await fetch(YIYAN_ENDPOINT, { cache: 'no-store' })
    if (!res.ok) return null
    const json = (await res.json()) as YiyanResponse
    const hitokoto = json.data?.hitokoto?.trim()
    if (!hitokoto) return null

    const rawFrom = json.data?.from?.trim() || ''
    const quote: QuoteItem = {
      text: hitokoto,
      author: rawFrom,
    }
    try {
      localStorage.setItem(QUOTE_CACHE_KEY, JSON.stringify(quote))
    } catch {
      // 忽略写入异常
    }
    return quote
  } catch {
    return null
  }
}
