import { BUILTIN_SHORTCUTS } from './builtinLinks'
import { buildIconProxyUrl } from './icon'
import type { SearchEngine, Settings, WorkspacePayload } from './schema'

export const GROUP_ICON_OPTIONS = [
  'Home',
  'Code2',
  'Sparkles',
  'Palette',
  'Briefcase',
  'Bookmark',
  'Globe',
  'Terminal',
  'Cpu',
  'Layers',
  'FolderHeart',
  'Compass',
  'BookOpen',
  'Clapperboard',
  'Music',
  'Gamepad2',
  'ShoppingBag',
  'Cloud',
  'Database',
  'Wrench',
  'Rocket',
  'Coffee',
  'Star',
  'Zap',
] as const

export const ACCENT_COLORS = [
  '#6366f1',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#f97316',
  '#ec4899',
  '#8b5cf6',
] as const

export const ICON_BG_PALETTE = [
  '#2563eb',
  '#4f46e5',
  '#7c3aed',
  '#db2777',
  '#e11d48',
  '#ea580c',
  '#d97706',
  '#059669',
  '#0d9488',
  '#0284c7',
  '#334155',
  '#111827',
] as const

export const PRESET_GRADIENTS = [
  {
    name: '星夜靛蓝',
    value: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 48%, #312e81 100%)',
  },
  {
    name: '极光深海',
    value: 'linear-gradient(135deg, #042f2e 0%, #0f172a 52%, #1d4ed8 100%)',
  },
  {
    name: '暮色紫霞',
    value: 'linear-gradient(135deg, #1e1b4b 0%, #581c87 50%, #be185d 100%)',
  },
  {
    name: '薄雾青岚',
    value: 'linear-gradient(135deg, #134e4a 0%, #0f766e 45%, #38bdf8 100%)',
  },
  {
    name: '暖阳琥珀',
    value: 'linear-gradient(135deg, #451a03 0%, #9a3412 52%, #f59e0b 100%)',
  },
  {
    name: '碳黑磨砂',
    value: 'linear-gradient(135deg, #09090b 0%, #18181b 55%, #27272a 100%)',
  },
  {
    name: '晴空微风',
    value: 'linear-gradient(135deg, #0369a1 0%, #38bdf8 55%, #818cf8 100%)',
  },
  {
    name: '森林晨雾',
    value: 'linear-gradient(135deg, #052e16 0%, #14532d 50%, #0d9488 100%)',
  },
] as const

export const CLOCK_FONTS = [
  // 复刻 go.itab.link 默认时钟：取自 iTab 的 HarmonyOS Sans 数字子集（仅 0-9 与冒号，Regular 单字重）
  // 线上 --time-font: HarmonyOS_Sans，桌面字重 400；字重切换由 ClockHeader 统一控制，与本项无关
  {
    id: 'harmony',
    label: '鸿蒙数字',
    css: '"HarmonyOS Sans Digits", "HarmonyOS Sans SC", "HarmonyOS Sans", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  { id: 'system', label: '系统默认', css: 'ui-sans-serif, system-ui, -apple-system, sans-serif' },
  { id: 'rounded', label: '现代圆润', css: '"SF Pro Rounded", "PingFang SC", "Microsoft YaHei", sans-serif' },
  { id: 'mono', label: '等宽数字', css: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace' },
  { id: 'serif', label: '优雅衬线', css: 'Georgia, "Noto Serif SC", Cambria, serif' },
] as const

export const FALLBACK_QUOTE = {
  text: '保持热爱，奔赴山海。',
  author: '-佚名-',
} as const

export const DEFAULT_SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'bing',
    name: '必应',
    urlTemplate: 'https://www.bing.com/search?q=%s',
    suggestKey: 'bing',
    shortLabel: 'Bing',
    color: '#0284c7',
    enabled: true,
  },
  {
    id: 'google',
    name: 'Google',
    urlTemplate: 'https://www.google.com/search?q=%s',
    suggestKey: 'google',
    shortLabel: 'G',
    color: '#2563eb',
    enabled: true,
  },
  {
    id: 'baidu',
    name: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd=%s',
    suggestKey: 'baidu',
    shortLabel: '度',
    color: '#1d4ed8',
    enabled: true,
  },
  {
    id: 'github',
    name: 'GitHub',
    urlTemplate: 'https://github.com/search?q=%s',
    suggestKey: 'none',
    shortLabel: 'GH',
    color: '#18181b',
    enabled: true,
  },
  {
    id: 'metaso',
    name: '秘塔 AI',
    urlTemplate: 'https://metaso.cn/?q=%s',
    suggestKey: 'none',
    isAI: true,
    shortLabel: 'AI',
    color: '#7c3aed',
    enabled: true,
  },
]

export interface CatalogSite {
  title: string
  url: string
  description: string
  category: string
  shortText: string
  bgColor: string
}

// 热门内置功能快捷图标（对标 go.itab.link 网址导航）+ 高频常用站点
export const SITE_CATALOG: CatalogSite[] = [
  ...BUILTIN_SHORTCUTS.map((item) => ({
    title: item.title,
    url: item.url,
    description: item.description,
    category: item.category,
    shortText: item.shortText,
    bgColor: item.bgColor,
  })),
  { title: 'GitHub', url: 'https://github.com', description: '代码托管与开源社区', category: '开发', shortText: 'GH', bgColor: '#18181b' },
  { title: 'Cloudflare', url: 'https://dash.cloudflare.com', description: 'Workers / D1 / R2 控制台', category: '开发', shortText: 'CF', bgColor: '#f97316' },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/zh-CN/', description: 'Web API 权威文档', category: '开发', shortText: 'MDN', bgColor: '#1e293b' },
  { title: 'ChatGPT', url: 'https://chatgpt.com', description: 'OpenAI 对话助手', category: 'AI', shortText: 'GPT', bgColor: '#10a37f' },
  { title: 'DeepSeek', url: 'https://chat.deepseek.com', description: '深度求索大模型', category: 'AI', shortText: 'DS', bgColor: '#4f46e5' },
  { title: 'DeepL 翻译', url: 'https://www.deepl.com/translator', description: '高精度多语翻译', category: '效率', shortText: 'DL', bgColor: '#0f172a' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com', description: '视频与学习社区', category: '常用', shortText: 'B站', bgColor: '#ec4899' },
  { title: '知乎', url: 'https://www.zhihu.com', description: '高质量问答与专栏', category: '常用', shortText: '知乎', bgColor: '#0284c7' },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  accentColor: '#6366f1',
  layoutMode: 'grid',
  showFooterQuote: true,
  sidebar: {
    position: 'left',
    width: 68,
    opacity: 0.36,
    autoHide: false,
    wheelSwitch: true,
    rememberLastGroup: true,
  },
  clock: {
    show: true,
    showDate: true,
    showWeekday: true,
    showLunar: true,
    hour24: true,
    showSeconds: false,
    fontSize: 70,
    fontFamily: 'harmony',
    bold: false,
  },
  search: {
    show: true,
    height: 46,
    radius: 23,
    opacity: 0.5,
    openInNewTab: true,
    showSuggest: true,
    showHistory: true,
  },
  icon: {
    style: 'rounded',
    size: 60,
    radius: 18,
    gap: 30,
    gapX: 30,
    gapY: 30,
    gapSync: true,
    opacity: 1,
    showLabel: true,
    labelSize: 12,
    maxWidth: 1350,
    openInNewTab: true,
    autoSort: true,
  },
  wallpaper: {
    mode: 'bing',
    value: '',
    blur: 0,
    maskOpacity: 18,
    bingAutoUpdate: true,
  },
}

// 仅在首次冷启动（D1 尚无任何记录）时生成极简初始桌面
export function createDefaultWorkspace(): WorkspacePayload {
  return {
    schemaVersion: 1,
    selectedEngineId: 'bing',
    searchEngines: DEFAULT_SEARCH_ENGINES.map((e) => ({ ...e })),
    settings: structuredClone(DEFAULT_SETTINGS),
    groups: [
      {
        id: 'group-home',
        name: '常用',
        icon: 'Home',
        items: [
          {
            id: 'widget-weather-default',
            type: 'widget',
            widgetId: 'weather',
            title: '天气',
            size: '2x2',
            config: {
              unit: 'C',
            },
          },
          {
            id: 'widget-calendar-default',
            type: 'widget',
            widgetId: 'calendar',
            title: '日历',
            size: '2x2',
            config: {
              weekStartsOn: 1,
            },
          },
          {
            id: 'widget-countdown-default',
            type: 'widget',
            widgetId: 'countdown',
            title: '倒数日',
            size: '2x2',
            config: {
              theme: 'lunar-night',
            },
          },
          {
            id: 'link-github',
            type: 'link',
            title: 'GitHub',
            url: 'https://github.com',
            description: '代码托管与开源社区',
            size: '1x1',
            icon: {
              mode: 'favicon',
              src: buildIconProxyUrl('https://github.com'),
              text: 'GH',
              bgColor: '#000000',
              textColor: '#ffffff',
            },
          },
          {
            id: 'link-cloudflare',
            type: 'link',
            title: 'Cloudflare',
            url: 'https://dash.cloudflare.com',
            description: 'Workers / D1 / R2 控制台',
            size: '2x1',
            icon: {
              mode: 'favicon',
              src: buildIconProxyUrl('https://www.cloudflare.com'),
              text: 'CF',
              bgColor: '#f38020',
              textColor: '#ffffff',
            },
          },
          {
            id: 'link-builtin-add',
            type: 'link',
            title: '添加图标',
            url: 'itab://add',
            description: '添加到桌面后，可以通过此图标快速打开添加图标功能',
            size: '1x1',
            icon: {
              mode: 'favicon',
              text: '+',
              bgColor: '#ffffff',
              textColor: '#ffffff',
            },
          },
        ],
      },
    ],
  }
}
