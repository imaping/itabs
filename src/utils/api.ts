import type {
  AuthStatusResponse,
  BackupSummary,
  BingWallpaperItem,
  MediaAssetSummary,
  SiteMetaResult,
  SyncPushRequest,
  WeatherForecastResponse,
  WeatherLocation,
  WorkspaceResponse,
  YearHolidaysResponse,
} from '@shared/schema'

export class ApiError extends Error {
  status: number
  data: Record<string, unknown>

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `请求失败 (${res.status})`,
      res.status,
      data,
    )
  }
  return data as T
}

export const api = {
  getAuthStatus: () => requestJson<AuthStatusResponse>('/api/auth/status'),
  login: (password: string) =>
    requestJson<{ ok: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getWorkspace: () => requestJson<WorkspaceResponse>('/api/workspace'),
  pushWorkspace: (body: SyncPushRequest) =>
    requestJson<{ revision: number; updatedAt: number }>('/api/workspace', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  getBackups: () => requestJson<{ backups: BackupSummary[] }>('/api/workspace/backups'),
  createBackup: (label: string) =>
    requestJson<{ backup: BackupSummary }>('/api/workspace/backups', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
  restoreBackup: (id: string) =>
    requestJson<WorkspaceResponse>(`/api/workspace/backups/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    }),
  deleteBackup: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/workspace/backups/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  fetchSiteMeta: (url: string, refresh = false) =>
    requestJson<SiteMetaResult>(
      `/api/meta/fetch?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`,
    ),

  getSearchSuggestions: (engine: string, q: string) =>
    requestJson<{ suggestions: string[] }>(
      `/api/search/suggest?engine=${encodeURIComponent(engine)}&q=${encodeURIComponent(q)}`,
    ),

  getBingWallpapers: () => requestJson<{ items: BingWallpaperItem[] }>('/api/wallpaper/bing'),

  listMedia: (kind?: 'wallpaper' | 'icon') =>
    requestJson<{ assets: MediaAssetSummary[] }>(
      kind ? `/api/media?kind=${encodeURIComponent(kind)}` : '/api/media',
    ),
  uploadMedia: (file: File, kind: 'wallpaper' | 'icon') => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('kind', kind)
    return requestJson<{ asset: MediaAssetSummary }>('/api/media/upload', {
      method: 'POST',
      body: formData,
    })
  },
  deleteMedia: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getWeather: (params?: {
    lat?: number
    lon?: number
    name?: string
    admin1?: string
    country?: string
    refresh?: boolean
  }) => {
    const qs = new URLSearchParams()
    if (params?.lat !== undefined && params?.lon !== undefined) {
      qs.set('lat', String(params.lat))
      qs.set('lon', String(params.lon))
    }
    if (params?.name) qs.set('name', params.name)
    if (params?.admin1) qs.set('admin1', params.admin1)
    if (params?.country) qs.set('country', params.country)
    if (params?.refresh) qs.set('refresh', '1')
    const query = qs.toString()
    return requestJson<WeatherForecastResponse>(`/api/weather/current${query ? `?${query}` : ''}`)
  },

  searchWeatherCity: (q: string) =>
    requestJson<{ items: WeatherLocation[] }>(`/api/weather/search?q=${encodeURIComponent(q)}`),

  getYearHolidays: (year: number) =>
    requestJson<YearHolidaysResponse>(`/api/calendar/holidays?year=${year}`),
}
