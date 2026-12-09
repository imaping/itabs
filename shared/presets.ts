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
  { id: 'system', label: '系统默认', css: 'ui-sans-serif, system-ui, -apple-system, sans-serif' },
  { id: 'rounded', label: '现代圆润', css: '"SF Pro Rounded", "PingFang SC", "Microsoft YaHei", sans-serif' },
  { id: 'mono', label: '等宽数字', css: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace' },
  { id: 'serif', label: '优雅衬线', css: 'Georgia, "Noto Serif SC", Cambria, serif' },
] as const

export const DAILY_QUOTES = [
  { text: '保持热爱，奔赴山海。', author: '佚名' },
  { text: '把精力留给真正重要的事，让工具为你隐身。', author: '极简主义' },
  { text: '种一棵树最好的时间是十年前，其次是现在。', author: 'Dambisa Moyo' },
  { text: '所有看似轻松的抵达，都源于日复一日的微末积累。', author: '佚名' },
  { text: '简约是复杂的终极形态。', author: '达·芬奇' },
  { text: '让我们的心尽可能重新变得清澈透亮，去感受即将到来的春天。', author: '加缪' },
] as const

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
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    urlTemplate: 'https://search.bilibili.com/all?keyword=%s',
    suggestKey: 'none',
    shortLabel: 'B站',
    color: '#ec4899',
    enabled: false,
  },
  {
    id: 'zhihu',
    name: '知乎',
    urlTemplate: 'https://www.zhihu.com/search?type=content&q=%s',
    suggestKey: 'none',
    shortLabel: '知',
    color: '#0284c7',
    enabled: false,
  },
  {
    id: 'mdn',
    name: 'MDN',
    urlTemplate: 'https://developer.mozilla.org/zh-CN/search?q=%s',
    suggestKey: 'none',
    shortLabel: 'MDN',
    color: '#0f172a',
    enabled: false,
  },
  {
    id: 'xiaohongshu',
    name: '小红书',
    urlTemplate: 'https://www.xiaohongshu.com/search_result?keyword=%s',
    suggestKey: 'none',
    shortLabel: '红',
    color: '#e11d48',
    enabled: false,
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

export const SITE_CATALOG: CatalogSite[] = [
  // AI
  { title: 'ChatGPT', url: 'https://chatgpt.com', description: 'OpenAI 对话助手', category: 'AI', shortText: 'GPT', bgColor: '#10a37f' },
  { title: 'Claude', url: 'https://claude.ai', description: 'Anthropic AI 助手', category: 'AI', shortText: 'CL', bgColor: '#d97706' },
  { title: 'Gemini', url: 'https://gemini.google.com', description: 'Google 多模态 AI', category: 'AI', shortText: 'GM', bgColor: '#2563eb' },
  { title: 'DeepSeek', url: 'https://chat.deepseek.com', description: '深度求索大模型', category: 'AI', shortText: 'DS', bgColor: '#4f46e5' },
  { title: 'Kimi', url: 'https://kimi.moonshot.cn', description: '长文本 AI 助手', category: 'AI', shortText: 'KM', bgColor: '#0f172a' },
  { title: '豆包', url: 'https://www.doubao.com', description: '字节跳动 AI 助手', category: 'AI', shortText: '豆', bgColor: '#0284c7' },
  { title: '秘塔 AI 搜索', url: 'https://metaso.cn', description: '无广告 AI 搜索引擎', category: 'AI', shortText: '秘塔', bgColor: '#7c3aed' },
  { title: 'Perplexity', url: 'https://www.perplexity.ai', description: '实时引用 AI 搜索', category: 'AI', shortText: 'PX', bgColor: '#0d9488' },

  // 开发
  { title: 'GitHub', url: 'https://github.com', description: '全球代码托管平台', category: '开发', shortText: 'GH', bgColor: '#18181b' },
  { title: 'Cloudflare', url: 'https://dash.cloudflare.com', description: 'Workers / D1 / R2 控制台', category: '开发', shortText: 'CF', bgColor: '#f97316' },
  { title: 'Vue.js', url: 'https://cn.vuejs.org', description: '渐进式 JavaScript 框架', category: '开发', shortText: 'Vue', bgColor: '#059669' },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/zh-CN/', description: 'Web 标准权威文档', category: '开发', shortText: 'MDN', bgColor: '#1e293b' },
  { title: 'Tailwind CSS', url: 'https://tailwindcss.com', description: '原子化 CSS 框架', category: '开发', shortText: 'TW', bgColor: '#0284c7' },
  { title: 'Hono', url: 'https://hono.dev', description: '边缘运行时 Web 框架', category: '开发', shortText: 'HN', bgColor: '#ea580c' },
  { title: 'Stack Overflow', url: 'https://stackoverflow.com', description: '开发者技术问答社区', category: '开发', shortText: 'SO', bgColor: '#d97706' },
  { title: '掘金', url: 'https://juejin.cn', description: '中文开发者社区', category: '开发', shortText: '掘', bgColor: '#2563eb' },
  { title: 'V2EX', url: 'https://www.v2ex.com', description: '创意工作者社区', category: '开发', shortText: 'V2', bgColor: '#334155' },
  { title: 'npm', url: 'https://www.npmjs.com', description: 'Node.js 包仓库', category: '开发', shortText: 'npm', bgColor: '#dc2626' },

  // 设计
  { title: 'Figma', url: 'https://www.figma.com', description: '协作界面设计工具', category: '设计', shortText: 'Fg', bgColor: '#7c3aed' },
  { title: 'Lucide Icons', url: 'https://lucide.dev', description: '开源简洁图标库', category: '设计', shortText: 'LC', bgColor: '#ea580c' },
  { title: 'Dribbble', url: 'https://dribbble.com', description: '全球设计师灵感社区', category: '设计', shortText: 'Dr', bgColor: '#db2777' },
  { title: 'Unsplash', url: 'https://unsplash.com', description: '免费高清摄影图库', category: '设计', shortText: 'Un', bgColor: '#18181b' },
  { title: '即时设计', url: 'https://js.design', description: '在线 UI 协作设计', category: '设计', shortText: '即时', bgColor: '#e11d48' },
  { title: 'Iconfont', url: 'https://www.iconfont.cn', description: '阿里矢量图标库', category: '设计', shortText: 'IF', bgColor: '#4f46e5' },

  // 效率
  { title: 'Notion', url: 'https://www.notion.so', description: '全能知识库与笔记', category: '效率', shortText: 'N', bgColor: '#18181b' },
  { title: '飞书文档', url: 'https://www.feishu.cn', description: '团队协作与云文档', category: '效率', shortText: '飞书', bgColor: '#2563eb' },
  { title: '语雀', url: 'https://www.yuque.com', description: '专业云端知识库', category: '效率', shortText: '语雀', bgColor: '#059669' },
  { title: 'DeepL 翻译', url: 'https://www.deepl.com/translator', description: '高精度 AI 翻译', category: '效率', shortText: 'DL', bgColor: '#0f172a' },
  { title: 'Excalidraw', url: 'https://excalidraw.com', description: '手绘风在线白板', category: '效率', shortText: 'EX', bgColor: '#6366f1' },
  { title: 'ProcessOn', url: 'https://www.processon.com', description: '在线流程图与思维导图', category: '效率', shortText: 'PO', bgColor: '#0284c7' },

  // 常用 / 影音社交
  { title: '哔哩哔哩', url: 'https://www.bilibili.com', description: '弹幕视频网站', category: '常用', shortText: 'B站', bgColor: '#ec4899' },
  { title: 'YouTube', url: 'https://www.youtube.com', description: '全球视频平台', category: '常用', shortText: 'YT', bgColor: '#dc2626' },
  { title: '知乎', url: 'https://www.zhihu.com', description: '中文高质量问答社区', category: '常用', shortText: '知乎', bgColor: '#0284c7' },
  { title: '小红书', url: 'https://www.xiaohongshu.com', description: '生活方式分享社区', category: '常用', shortText: '红书', bgColor: '#e11d48' },
  { title: '微博', url: 'https://weibo.com', description: '实时热点与社交', category: '常用', shortText: '微博', bgColor: '#ea580c' },
  { title: '微信读书', url: 'https://weread.qq.com', description: '网页版在线阅读', category: '常用', shortText: '读书', bgColor: '#2563eb' },
  { title: '豆瓣', url: 'https://www.douban.com', description: '书影音评分与社区', category: '常用', shortText: '豆瓣', bgColor: '#059669' },
  { title: '京东', url: 'https://www.jd.com', description: '品质电商购物', category: '常用', shortText: '京东', bgColor: '#dc2626' },
  { title: '淘宝', url: 'https://www.taobao.com', description: '综合购物平台', category: '常用', shortText: '淘宝', bgColor: '#f97316' },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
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
    fontSize: 72,
    fontFamily: 'system',
    bold: false,
  },
  search: {
    show: true,
    height: 48,
    radius: 24,
    opacity: 0.45,
    openInNewTab: true,
    showSuggest: true,
    showHistory: true,
  },
  icon: {
    style: 'rounded',
    size: 64,
    radius: 18,
    gap: 24,
    opacity: 1,
    showLabel: true,
    labelSize: 12,
    maxWidth: 1180,
    openInNewTab: true,
  },
  wallpaper: {
    mode: 'gradient',
    value: PRESET_GRADIENTS[0].value,
    blur: 0,
    maskOpacity: 24,
    bingAutoUpdate: true,
  },
}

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
            id: 'link-github',
            type: 'link',
            title: 'GitHub',
            url: 'https://github.com',
            description: '代码托管与开源社区',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://github.com/favicon.ico', text: 'GH', bgColor: '#18181b', textColor: '#ffffff' },
          },
          {
            id: 'link-cloudflare',
            type: 'link',
            title: 'Cloudflare',
            url: 'https://dash.cloudflare.com',
            description: 'Workers / D1 / R2 控制台',
            size: '2x1',
            icon: { mode: 'favicon', src: 'https://www.cloudflare.com/favicon.ico', text: 'CF', bgColor: '#f97316', textColor: '#ffffff' },
          },
          {
            id: 'link-bilibili',
            type: 'link',
            title: '哔哩哔哩',
            url: 'https://www.bilibili.com',
            description: '视频与学习社区',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://www.bilibili.com/favicon.ico', text: 'B站', bgColor: '#ec4899', textColor: '#ffffff' },
          },
          {
            id: 'link-zhihu',
            type: 'link',
            title: '知乎',
            url: 'https://www.zhihu.com',
            description: '问答与专栏',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://static.zhihu.com/heifetz/favicon.ico', text: '知乎', bgColor: '#0284c7', textColor: '#ffffff' },
          },
          {
            id: 'link-deepl',
            type: 'link',
            title: 'DeepL 翻译',
            url: 'https://www.deepl.com/translator',
            description: '高精度多语翻译',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://static.deepl.com/img/favicon/favicon_96.png', text: 'DL', bgColor: '#0f172a', textColor: '#ffffff' },
          },
          {
            id: 'folder-reading',
            type: 'folder',
            title: '资讯与阅读',
            size: '1x1',
            children: [
              {
                id: 'link-weread',
                type: 'link',
                title: '微信读书',
                url: 'https://weread.qq.com',
                size: '1x1',
                icon: { mode: 'favicon', src: 'https://weread.qq.com/favicon.ico', text: '读书', bgColor: '#2563eb', textColor: '#ffffff' },
              },
              {
                id: 'link-douban',
                type: 'link',
                title: '豆瓣',
                url: 'https://www.douban.com',
                size: '1x1',
                icon: { mode: 'favicon', src: 'https://www.douban.com/favicon.ico', text: '豆瓣', bgColor: '#059669', textColor: '#ffffff' },
              },
              {
                id: 'link-v2ex',
                type: 'link',
                title: 'V2EX',
                url: 'https://www.v2ex.com',
                size: '1x1',
                icon: { mode: 'favicon', src: 'https://www.v2ex.com/static/favicon.ico', text: 'V2', bgColor: '#334155', textColor: '#ffffff' },
              },
            ],
          },
        ],
      },
      {
        id: 'group-dev',
        name: '开发',
        icon: 'Code2',
        items: [
          {
            id: 'link-vue',
            type: 'link',
            title: 'Vue 3 文档',
            url: 'https://cn.vuejs.org',
            description: '渐进式前端框架官方文档',
            size: '2x1',
            icon: { mode: 'favicon', src: 'https://cn.vuejs.org/logo.svg', text: 'Vue', bgColor: '#059669', textColor: '#ffffff' },
          },
          {
            id: 'link-mdn',
            type: 'link',
            title: 'MDN Docs',
            url: 'https://developer.mozilla.org/zh-CN/',
            description: 'Web API 权威参考',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://developer.mozilla.org/favicon-48x48.png', text: 'MDN', bgColor: '#1e293b', textColor: '#ffffff' },
          },
          {
            id: 'link-tailwind',
            type: 'link',
            title: 'Tailwind CSS',
            url: 'https://tailwindcss.com',
            description: '原子化 CSS 文档',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://tailwindcss.com/favicons/favicon-32x32.png', text: 'TW', bgColor: '#0284c7', textColor: '#ffffff' },
          },
          {
            id: 'link-hono',
            type: 'link',
            title: 'Hono',
            url: 'https://hono.dev',
            description: 'Cloudflare Workers 路由框架',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://hono.dev/favicon.ico', text: 'HN', bgColor: '#ea580c', textColor: '#ffffff' },
          },
          {
            id: 'link-juejin',
            type: 'link',
            title: '掘金',
            url: 'https://juejin.cn',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://lf-web-assets.juejin.cn/obj/juejin-web/xitu_juejin_web/static/favicons/favicon-32x32.png', text: '掘', bgColor: '#2563eb', textColor: '#ffffff' },
          },
        ],
      },
      {
        id: 'group-ai',
        name: 'AI',
        icon: 'Sparkles',
        items: [
          {
            id: 'link-deepseek',
            type: 'link',
            title: 'DeepSeek',
            url: 'https://chat.deepseek.com',
            description: '深度思考大模型',
            size: '2x1',
            icon: { mode: 'favicon', src: 'https://chat.deepseek.com/favicon.svg', text: 'DS', bgColor: '#4f46e5', textColor: '#ffffff' },
          },
          {
            id: 'link-chatgpt',
            type: 'link',
            title: 'ChatGPT',
            url: 'https://chatgpt.com',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://chatgpt.com/favicon.ico', text: 'GPT', bgColor: '#10a37f', textColor: '#ffffff' },
          },
          {
            id: 'link-claude',
            type: 'link',
            title: 'Claude',
            url: 'https://claude.ai',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://claude.ai/favicon.ico', text: 'CL', bgColor: '#d97706', textColor: '#ffffff' },
          },
          {
            id: 'link-gemini',
            type: 'link',
            title: 'Gemini',
            url: 'https://gemini.google.com',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://www.gstatic.com/lamda/images/gemini_favicon_f069958c85030456e93de685481c559f160ea06b.png', text: 'GM', bgColor: '#2563eb', textColor: '#ffffff' },
          },
          {
            id: 'link-metaso',
            type: 'link',
            title: '秘塔 AI 搜索',
            url: 'https://metaso.cn',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://metaso.cn/favicon.ico', text: '秘塔', bgColor: '#7c3aed', textColor: '#ffffff' },
          },
        ],
      },
      {
        id: 'group-design',
        name: '设计',
        icon: 'Palette',
        items: [
          {
            id: 'link-figma',
            type: 'link',
            title: 'Figma',
            url: 'https://www.figma.com',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://static.figma.com/app/icon/1/favicon.svg', text: 'Fg', bgColor: '#7c3aed', textColor: '#ffffff' },
          },
          {
            id: 'link-lucide',
            type: 'link',
            title: 'Lucide Icons',
            url: 'https://lucide.dev',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://lucide.dev/favicon.ico', text: 'LC', bgColor: '#ea580c', textColor: '#ffffff' },
          },
          {
            id: 'link-unsplash',
            type: 'link',
            title: 'Unsplash',
            url: 'https://unsplash.com',
            size: '1x1',
            icon: { mode: 'favicon', src: 'https://unsplash.com/favicon-32x32.png', text: 'Un', bgColor: '#18181b', textColor: '#ffffff' },
          },
        ],
      },
    ],
  }
}
