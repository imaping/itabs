import { FALLBACK_QUOTE } from '@shared/presets'

export interface QuoteItem {
  text: string
  author: string
}

const QUOTE_CACHE_KEY = 'itabs_last_quote_v1'
const RANDOM_NOTE_ENDPOINT = 'https://card.gudong.site/api/random-note'

interface RandomNoteResponse {
  content?: string
  author?: string
  collectionName?: string
  source?: string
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
    const res = await fetch(RANDOM_NOTE_ENDPOINT, { cache: 'no-store' })
    if (!res.ok) return null
    const json = (await res.json()) as RandomNoteResponse
    const content = json.content?.trim()
    if (!content) return null

    const author = json.author?.trim() || json.collectionName?.trim() || json.source?.trim() || ''
    const quote: QuoteItem = {
      text: content,
      author,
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
