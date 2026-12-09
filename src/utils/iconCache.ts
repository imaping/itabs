export type IconLoadState = 'loaded' | 'error'

const iconStateMap = new Map<string, IconLoadState>()
const MAX_ENTRIES = 600

function trimIfNeeded() {
  if (iconStateMap.size <= MAX_ENTRIES) return
  const firstKey = iconStateMap.keys().next().value
  if (firstKey !== undefined) {
    iconStateMap.delete(firstKey)
  }
}

export function getIconStatus(src?: string): IconLoadState | undefined {
  if (!src) return undefined
  return iconStateMap.get(src)
}

export function markIconLoaded(src?: string) {
  if (!src) return
  iconStateMap.set(src, 'loaded')
  trimIfNeeded()
}

export function markIconError(src?: string) {
  if (!src) return
  iconStateMap.set(src, 'error')
  trimIfNeeded()
}

export function clearIconStatus(src?: string) {
  if (!src) return
  iconStateMap.delete(src)
}

export function clearIconStatusByPrefix(prefix: string) {
  for (const key of iconStateMap.keys()) {
    if (key.startsWith(prefix)) {
      iconStateMap.delete(key)
    }
  }
}
