import { z } from 'zod'

export const GridSizeSchema = z.enum(['1x1', '2x1', '1x2', '2x2', '4x2'])
export type GridSize = z.infer<typeof GridSizeSchema>

export const LinkIconConfigSchema = z.object({
  mode: z.enum(['favicon', 'text', 'upload']),
  // 允许内联 128×128 压缩后的自定义上传图标 Data URL（通常 3~15KB），便于随备份与 WebDAV 迁移
  src: z.string().max(65536).optional(),
  text: z.string().max(8).optional(),
  bgColor: z.string().max(128).optional(),
  textColor: z.string().max(32).optional(),
})
export type LinkIconConfig = z.infer<typeof LinkIconConfigSchema>

/**
 * 自由布局坐标（0 基网格列/行起点，对标 go.itab.link 的 item.pos.x / pos.y）
 * 仅「自由布局」模式生效；自动整理模式下由网格自动排布，坐标会被清空
 */
export const GridItemPosSchema = z.object({
  x: z.number().int().min(0).max(99),
  y: z.number().int().min(0).max(999),
})
export type GridItemPos = z.infer<typeof GridItemPosSchema>

export const LinkItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('link'),
  title: z.string().min(1).max(80),
  url: z.string().min(1).max(2048),
  description: z.string().max(160).optional(),
  size: GridSizeSchema.default('1x1'),
  icon: LinkIconConfigSchema,
  openInNewTab: z.boolean().optional(),
  pos: GridItemPosSchema.optional(),
})
export type LinkItem = z.infer<typeof LinkItemSchema>

export const FolderItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('folder'),
  title: z.string().min(1).max(60),
  size: GridSizeSchema.default('1x1'),
  children: z.array(LinkItemSchema).max(100),
  pos: GridItemPosSchema.optional(),
})
export type FolderItem = z.infer<typeof FolderItemSchema>

export const WidgetItemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal('widget'),
  widgetId: z.string().min(1).max(64),
  title: z.string().max(60).optional(),
  size: GridSizeSchema.default('2x2'),
  config: z.record(z.unknown()).default({}),
  pos: GridItemPosSchema.optional(),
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

export const DEFAULT_WALLPAPER_GRADIENT =
  'linear-gradient(135deg, #0f172a 0%, #1e1b4b 48%, #312e81 100%)'

const RawWallpaperConfigSchema = z.object({
  mode: z.enum(['bing', 'gradient', 'solid', 'url', 'local']).default('bing'),
  value: z.string().max(2048).default(''),
  blur: z.number().min(0).max(40).default(0),
  maskOpacity: z.number().min(0).max(90).default(18),
  bingAutoUpdate: z.boolean().default(true),
})

// 兼容旧版 r2 壁纸记录：自动平滑降级为默认渐变，避免老缓存解析失败
export const WallpaperConfigSchema = z.preprocess((input) => {
  if (input && typeof input === 'object' && 'mode' in input && (input as { mode?: unknown }).mode === 'r2') {
    return {
      ...(input as Record<string, unknown>),
      mode: 'gradient',
      value: DEFAULT_WALLPAPER_GRADIENT,
    }
  }
  return input
}, RawWallpaperConfigSchema)
export type WallpaperConfig = z.infer<typeof RawWallpaperConfigSchema>

const RawIconConfigSchema = z.object({
  style: z.enum(['rounded', 'circle']).default('rounded'),
  size: z.number().min(44).max(96).default(60),
  radius: z.number().min(0).max(48).default(18),
  gap: z.number().min(10).max(64).default(30),
  gapX: z.number().min(10).max(64).default(30),
  gapY: z.number().min(16).max(64).default(30),
  gapSync: z.boolean().default(true),
  opacity: z.number().min(0.4).max(1).default(1),
  showLabel: z.boolean().default(true),
  labelSize: z.number().min(11).max(16).default(12),
  maxWidth: z.number().min(760).max(1800).default(1350),
  openInNewTab: z.boolean().default(true),
  // 自动整理（true，默认，紧凑排布） / 自由布局（false，图标保留自定义坐标）
  autoSort: z.boolean().default(true),
})

// 兼容旧版仅配置单一 gap 的缓存/备份：自动平滑映射到 gapX / gapY
const IconConfigSchema = z.preprocess((input) => {
  if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>
    const legacyGap = typeof obj.gap === 'number' ? obj.gap : undefined
    return {
      ...obj,
      gapX: obj.gapX ?? legacyGap,
      gapY: obj.gapY ?? (legacyGap !== undefined ? Math.max(16, legacyGap) : undefined),
    }
  }
  return input
}, RawIconConfigSchema)

export const SettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('light'),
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
    fontSize: z.number().min(36).max(120).default(70),
    fontFamily: z.string().max(64).default('harmony'),
    bold: z.boolean().default(false),
  }),
  search: z.object({
    show: z.boolean().default(true),
    height: z.number().min(36).max(60).default(46),
    radius: z.number().min(8).max(32).default(23),
    opacity: z.number().min(0.15).max(1).default(0.5),
    openInNewTab: z.boolean().default(true),
    showSuggest: z.boolean().default(true),
    showHistory: z.boolean().default(true),
  }),
  icon: IconConfigSchema,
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

// ===== 分模块备份文件格式（对标 go.itab.link .itabdata） =====
export const BackupModuleKeySchema = z.enum(['links', 'widgets', 'settings', 'searchEngines'])
export type BackupModuleKey = z.infer<typeof BackupModuleKeySchema>

export const ItabBackupEnvelopeSchema = z.object({
  format: z.literal('itabs-backup'),
  version: z.number().int().min(1).default(1),
  exportedAt: z.number().int(),
  modules: z.array(BackupModuleKeySchema).min(1),
  data: z.object({
    groups: z.array(NavGroupSchema).min(1).max(30).optional(),
    settings: SettingsSchema.optional(),
    searchEngines: z.array(SearchEngineSchema).min(1).max(30).optional(),
    selectedEngineId: z.string().min(1).max(64).optional(),
  }),
})
export type ItabBackupEnvelope = z.infer<typeof ItabBackupEnvelopeSchema>

// ===== WebDAV 同步配置（仅本机保存，绝不进入导出备份文件） =====
export const WebDavConfigSchema = z.object({
  enabled: z.boolean().default(false),
  endpoint: z.string().max(1024).default(''),
  username: z.string().max(256).default(''),
  password: z.string().max(256).default(''),
  remotePath: z.string().max(512).default('/itabs/workspace.itabdata'),
  useProxy: z.boolean().default(true),
  autoSync: z.boolean().default(false),
  lastSyncAt: z.number().int().nullable().default(null),
})
export type WebDavConfig = z.infer<typeof WebDavConfigSchema>

export interface LocalWallpaperMeta {
  id: string
  refUrl: string
  filename: string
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

/**
 * 假期年表抓取状态：
 * - ok：拿到官方年表
 * - miss：上游尚未发布该年份（404）
 * - error：网络异常 / 源不可用（可较快重试）
 */
export type HolidayFetchStatus = 'ok' | 'miss' | 'error'

export interface YearHolidaysResponse {
  year: number
  days: Record<string, HolidayDayInfo>
  status?: HolidayFetchStatus
}
