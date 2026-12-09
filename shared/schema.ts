import { z } from 'zod'

export const GridSizeSchema = z.enum(['1x1', '2x1', '1x2', '2x2', '4x2'])
export type GridSize = z.infer<typeof GridSizeSchema>

export const LinkIconConfigSchema = z.object({
  mode: z.enum(['favicon', 'text', 'upload']),
  src: z.string().max(2048).optional(),
  text: z.string().max(8).optional(),
  bgColor: z.string().max(128).optional(),
  textColor: z.string().max(32).optional(),
})
export type LinkIconConfig = z.infer<typeof LinkIconConfigSchema>

export const LinkItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('link'),
  title: z.string().min(1).max(80),
  url: z.string().min(1).max(2048),
  description: z.string().max(160).optional(),
  size: GridSizeSchema.default('1x1'),
  icon: LinkIconConfigSchema,
  openInNewTab: z.boolean().optional(),
})
export type LinkItem = z.infer<typeof LinkItemSchema>

export const FolderItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('folder'),
  title: z.string().min(1).max(60),
  size: z.enum(['1x1', '2x2']).default('1x1'),
  children: z.array(LinkItemSchema).max(100),
})
export type FolderItem = z.infer<typeof FolderItemSchema>

// 预留轻量小组件槽位，后续需要时直接扩展即可
export const WidgetItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('widget'),
  widgetId: z.string().min(1).max(64),
  title: z.string().max(60).optional(),
  size: GridSizeSchema.default('2x2'),
  config: z.record(z.unknown()).default({}),
})
export type WidgetItem = z.infer<typeof WidgetItemSchema>

export const GridItemSchema = z.discriminatedUnion('type', [
  LinkItemSchema,
  FolderItemSchema,
  WidgetItemSchema,
])
export type GridItem = z.infer<typeof GridItemSchema>

export const NavGroupSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(32),
  icon: z.string().min(1).max(40).default('Home'),
  items: z.array(GridItemSchema).max(300),
})
export type NavGroup = z.infer<typeof NavGroupSchema>

export const SearchEngineSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(32),
  urlTemplate: z.string().min(1).max(1024),
  suggestKey: z.enum(['bing', 'baidu', 'google', 'none']).default('bing'),
  isAI: z.boolean().optional(),
  shortLabel: z.string().max(6).optional(),
  color: z.string().max(32).optional(),
  enabled: z.boolean().default(true),
})
export type SearchEngine = z.infer<typeof SearchEngineSchema>

export const WallpaperConfigSchema = z.object({
  mode: z.enum(['bing', 'gradient', 'solid', 'url', 'r2']).default('gradient'),
  value: z.string().max(2048).default('linear-gradient(135deg, #0f172a 0%, #1e1b4b 48%, #312e81 100%)'),
  blur: z.number().min(0).max(40).default(0),
  maskOpacity: z.number().min(0).max(90).default(24),
  bingAutoUpdate: z.boolean().default(true),
})
export type WallpaperConfig = z.infer<typeof WallpaperConfigSchema>

export const SettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('dark'),
  accentColor: z.string().max(32).default('#6366f1'),
  layoutMode: z.enum(['grid', 'minimal']).default('grid'),
  showFooterQuote: z.boolean().default(true),
  sidebar: z.object({
    position: z.enum(['left', 'right']).default('left'),
    width: z.number().min(52).max(112).default(68),
    opacity: z.number().min(0.1).max(1).default(0.36),
    autoHide: z.boolean().default(false),
    wheelSwitch: z.boolean().default(true),
    rememberLastGroup: z.boolean().default(true),
  }),
  clock: z.object({
    show: z.boolean().default(true),
    showDate: z.boolean().default(true),
    showWeekday: z.boolean().default(true),
    showLunar: z.boolean().default(true),
    hour24: z.boolean().default(true),
    showSeconds: z.boolean().default(false),
    fontSize: z.number().min(36).max(120).default(72),
    fontFamily: z.string().max(64).default('system'),
    bold: z.boolean().default(false),
  }),
  search: z.object({
    show: z.boolean().default(true),
    height: z.number().min(38).max(60).default(48),
    radius: z.number().min(8).max(32).default(24),
    opacity: z.number().min(0.15).max(1).default(0.45),
    openInNewTab: z.boolean().default(true),
    showSuggest: z.boolean().default(true),
    showHistory: z.boolean().default(true),
  }),
  icon: z.object({
    style: z.enum(['rounded', 'circle']).default('rounded'),
    size: z.number().min(52).max(96).default(64),
    radius: z.number().min(0).max(32).default(18),
    gap: z.number().min(12).max(48).default(24),
    opacity: z.number().min(0.4).max(1).default(1),
    showLabel: z.boolean().default(true),
    labelSize: z.number().min(11).max(16).default(12),
    maxWidth: z.number().min(760).max(1600).default(1180),
    openInNewTab: z.boolean().default(true),
  }),
  wallpaper: WallpaperConfigSchema,
})
export type Settings = z.infer<typeof SettingsSchema>

export const WorkspacePayloadSchema = z.object({
  schemaVersion: z.number().int().min(1).default(1),
  groups: z.array(NavGroupSchema).min(1).max(30),
  searchEngines: z.array(SearchEngineSchema).min(1).max(30),
  selectedEngineId: z.string().min(1).max(64),
  settings: SettingsSchema,
})
export type WorkspacePayload = z.infer<typeof WorkspacePayloadSchema>

export const SyncPushRequestSchema = z.object({
  baseRevision: z.number().int().min(0),
  force: z.boolean().optional(),
  backupLabel: z.string().max(60).optional(),
  payload: WorkspacePayloadSchema,
})
export type SyncPushRequest = z.infer<typeof SyncPushRequestSchema>

export interface WorkspaceResponse {
  revision: number
  updatedAt: number
  payload: WorkspacePayload
}

export interface AuthStatusResponse {
  accessMode: 'public-readonly' | 'private'
  authenticated: boolean
  passwordConfigured: boolean
}

export interface BackupSummary {
  id: string
  label: string
  revision: number
  createdAt: number
}

export interface MediaAssetSummary {
  id: string
  kind: 'wallpaper' | 'icon'
  url: string
  filename: string | null
  mimeType: string
  sizeBytes: number
  createdAt: number
}

export interface BingWallpaperItem {
  date: string
  title: string
  copyright: string
  url: string
  thumbUrl: string
}

export interface SiteMetaResult {
  url: string
  title: string
  description?: string
  favicon?: string
  bgColor?: string
}

export interface WeatherLocation {
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
  timezone?: string
}

export interface WeatherHourlyItem {
  time: string
  temperature: number
  weatherCode: number
  precipitationProbability: number
}

export interface WeatherDailyItem {
  date: string
  weatherCode: number
  tempMax: number
  tempMin: number
  precipitationProbabilityMax: number
  sunrise?: string
  sunset?: string
}

export interface WeatherForecastResponse {
  provider?: 'qweather' | 'open-meteo'
  location: WeatherLocation
  updatedAt: number
  current: {
    temperature: number
    apparentTemperature: number
    humidity: number
    pressure: number
    windSpeed: number
    windDirection: number
    weatherCode: number
    isDay: boolean
    precipitation: number
  }
  aqi?: {
    usAqi: number
    pm25?: number
  }
  hourly: WeatherHourlyItem[]
  daily: WeatherDailyItem[]
}

export interface HolidayDayInfo {
  name: string
  isRest: boolean
  isWork: boolean
}

export interface YearHolidaysResponse {
  year: number
  days: Record<string, HolidayDayInfo>
}
