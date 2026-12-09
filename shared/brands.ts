export interface BrandSiteEntry {
  domains: string[]
  name: string
  slug: string
  bgColor: string
  fgColor: string
  description?: string
}

/**
 * 高频站点品牌图标目录（对标 iTab 官方图标库）
 * - 基于开源 Simple Icons 标准矢量图形，在 Worker 端自动包装安全留白并持久化至 R2
 * - 前后端共享，确保桌面、精选列表、书签导入与自动获取的底色完全一致
 */
export const BRAND_CATALOG: readonly BrandSiteEntry[] = [
  // ===== 开发 & 云服务 =====
  {
    domains: ['github.com'],
    name: 'GitHub',
    slug: 'github',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '代码托管与开源社区',
  },
  {
    domains: ['gitlab.com'],
    name: 'GitLab',
    slug: 'gitlab',
    bgColor: '#fc6d26',
    fgColor: '#ffffff',
    description: '一体化 DevOps 平台',
  },
  {
    domains: ['gitee.com'],
    name: 'Gitee',
    slug: 'gitee',
    bgColor: '#c71d23',
    fgColor: '#ffffff',
    description: '开源中国代码托管',
  },
  {
    domains: ['cloudflare.com'],
    name: 'Cloudflare',
    slug: 'cloudflare',
    bgColor: '#f38020',
    fgColor: '#ffffff',
    description: 'Workers / D1 / R2 与全球边缘网络',
  },
  {
    domains: ['vercel.com'],
    name: 'Vercel',
    slug: 'vercel',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '前端云托管与部署平台',
  },
  {
    domains: ['netlify.com'],
    name: 'Netlify',
    slug: 'netlify',
    bgColor: '#00c7b7',
    fgColor: '#ffffff',
    description: '现代 Web 应用托管平台',
  },
  {
    domains: ['docker.com'],
    name: 'Docker',
    slug: 'docker',
    bgColor: '#2496ed',
    fgColor: '#ffffff',
    description: '容器化应用平台',
  },
  {
    domains: ['npmjs.com'],
    name: 'npm',
    slug: 'npm',
    bgColor: '#cb3837',
    fgColor: '#ffffff',
    description: 'JavaScript 包管理仓库',
  },
  {
    domains: ['developer.mozilla.org'],
    name: 'MDN Web Docs',
    slug: 'mdnwebdocs',
    bgColor: '#1b1b1b',
    fgColor: '#ffffff',
    description: 'Web API 权威文档',
  },
  {
    domains: ['stackoverflow.com'],
    name: 'Stack Overflow',
    slug: 'stackoverflow',
    bgColor: '#f58025',
    fgColor: '#ffffff',
    description: '开发者技术问答社区',
  },
  {
    domains: ['vuejs.org', 'cn.vuejs.org'],
    name: 'Vue.js',
    slug: 'vuedotjs',
    bgColor: '#ffffff',
    fgColor: '#4fc08d',
    description: '渐进式 JavaScript 框架',
  },
  {
    domains: ['react.dev', 'reactjs.org'],
    name: 'React',
    slug: 'react',
    bgColor: '#20232a',
    fgColor: '#61dafb',
    description: '用于构建用户界面的库',
  },
  {
    domains: ['vite.dev', 'vitejs.dev'],
    name: 'Vite',
    slug: 'vite',
    bgColor: '#646cff',
    fgColor: '#ffffff',
    description: '下一代前端构建工具',
  },
  {
    domains: ['typescriptlang.org'],
    name: 'TypeScript',
    slug: 'typescript',
    bgColor: '#3178c6',
    fgColor: '#ffffff',
    description: '带类型系统的 JavaScript',
  },
  {
    domains: ['tailwindcss.com'],
    name: 'Tailwind CSS',
    slug: 'tailwindcss',
    bgColor: '#06b6d4',
    fgColor: '#ffffff',
    description: '原子化 CSS 框架',
  },
  {
    domains: ['nodejs.org'],
    name: 'Node.js',
    slug: 'nodedotjs',
    bgColor: '#5fa04e',
    fgColor: '#ffffff',
    description: 'JavaScript 运行时',
  },
  {
    domains: ['python.org'],
    name: 'Python',
    slug: 'python',
    bgColor: '#3776ab',
    fgColor: '#ffffff',
    description: 'Python 官方网站',
  },
  {
    domains: ['rust-lang.org'],
    name: 'Rust',
    slug: 'rust',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '高性能系统编程语言',
  },
  {
    domains: ['go.dev', 'golang.org'],
    name: 'Go',
    slug: 'go',
    bgColor: '#00add8',
    fgColor: '#ffffff',
    description: 'Go 语言官网',
  },
  {
    domains: ['huggingface.co'],
    name: 'Hugging Face',
    slug: 'huggingface',
    bgColor: '#ffd21e',
    fgColor: '#18181b',
    description: '开源 AI 模型与数据集社区',
  },
  {
    domains: ['codepen.io'],
    name: 'CodePen',
    slug: 'codepen',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '在线前端代码实验室',
  },
  {
    domains: ['leetcode.com', 'leetcode.cn'],
    name: 'LeetCode',
    slug: 'leetcode',
    bgColor: '#ffa116',
    fgColor: '#ffffff',
    description: '算法与编程刷题平台',
  },

  // ===== AI 助手 =====
  {
    domains: ['chatgpt.com', 'chat.openai.com', 'openai.com'],
    name: 'ChatGPT',
    slug: 'openai',
    bgColor: '#10a37f',
    fgColor: '#ffffff',
    description: 'OpenAI 对话助手',
  },
  {
    domains: ['claude.ai', 'anthropic.com'],
    name: 'Claude',
    slug: 'claude',
    bgColor: '#d97757',
    fgColor: '#ffffff',
    description: 'Anthropic AI 助手',
  },
  {
    domains: ['gemini.google.com'],
    name: 'Gemini',
    slug: 'googlegemini',
    bgColor: '#4285f4',
    fgColor: '#ffffff',
    description: 'Google AI 助手',
  },
  {
    domains: ['perplexity.ai'],
    name: 'Perplexity',
    slug: 'perplexity',
    bgColor: '#1fb8cd',
    fgColor: '#ffffff',
    description: 'AI 问答搜索引擎',
  },
  {
    domains: ['cursor.com', 'cursor.sh'],
    name: 'Cursor',
    slug: 'cursor',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: 'AI 代码编辑器',
  },

  // ===== 效率 & 设计 & 协作 =====
  {
    domains: ['deepl.com'],
    name: 'DeepL 翻译',
    slug: 'deepl',
    bgColor: '#0f2b46',
    fgColor: '#ffffff',
    description: '高精度多语翻译',
  },
  {
    domains: ['notion.so', 'notion.site'],
    name: 'Notion',
    slug: 'notion',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '笔记与知识库工作台',
  },
  {
    domains: ['figma.com'],
    name: 'Figma',
    slug: 'figma',
    bgColor: '#1e1e1e',
    fgColor: '#ffffff',
    description: '在线协作界面设计工具',
  },
  {
    domains: ['linear.app'],
    name: 'Linear',
    slug: 'linear',
    bgColor: '#5e6ad2',
    fgColor: '#ffffff',
    description: '现代产品与项目管理',
  },
  {
    domains: ['obsidian.md'],
    name: 'Obsidian',
    slug: 'obsidian',
    bgColor: '#7c3aed',
    fgColor: '#ffffff',
    description: '双链 Markdown 知识库',
  },
  {
    domains: ['yuque.com'],
    name: '语雀',
    slug: 'yuque',
    bgColor: '#00b96b',
    fgColor: '#ffffff',
    description: '专业云端知识库',
  },
  {
    domains: ['slack.com'],
    name: 'Slack',
    slug: 'slack',
    bgColor: '#4a154b',
    fgColor: '#ffffff',
    description: '团队协作沟通工具',
  },
  {
    domains: ['discord.com'],
    name: 'Discord',
    slug: 'discord',
    bgColor: '#5865f2',
    fgColor: '#ffffff',
    description: '社群语音与聊天平台',
  },
  {
    domains: ['telegram.org', 'web.telegram.org', 't.me'],
    name: 'Telegram',
    slug: 'telegram',
    bgColor: '#26a5e4',
    fgColor: '#ffffff',
    description: '即时通讯工具',
  },
  {
    domains: ['mail.google.com'],
    name: 'Gmail',
    slug: 'gmail',
    bgColor: '#ffffff',
    fgColor: '#ea4335',
    description: 'Google 电子邮箱',
  },
  {
    domains: ['drive.google.com'],
    name: 'Google Drive',
    slug: 'googledrive',
    bgColor: '#ffffff',
    fgColor: '#4285f4',
    description: 'Google 云端硬盘',
  },
  {
    domains: ['google.com'],
    name: 'Google',
    slug: 'google',
    bgColor: '#ffffff',
    fgColor: '#4285f4',
    description: '全球搜索引擎',
  },

  // ===== 视频 & 社区 & 日常常用 =====
  {
    domains: ['bilibili.com'],
    name: '哔哩哔哩',
    slug: 'bilibili',
    bgColor: '#fb7299',
    fgColor: '#ffffff',
    description: '视频与学习社区',
  },
  {
    domains: ['zhihu.com'],
    name: '知乎',
    slug: 'zhihu',
    bgColor: '#0066ff',
    fgColor: '#ffffff',
    description: '高质量问答与专栏',
  },
  {
    domains: ['juejin.cn'],
    name: '稀土掘金',
    slug: 'juejin',
    bgColor: '#1e80ff',
    fgColor: '#ffffff',
    description: '中文开发者技术社区',
  },
  {
    domains: ['baidu.com'],
    name: '百度',
    slug: 'baidu',
    bgColor: '#2932e1',
    fgColor: '#ffffff',
    description: '中文搜索引擎',
  },
  {
    domains: ['weibo.com'],
    name: '微博',
    slug: 'sinaweibo',
    bgColor: '#e6162d',
    fgColor: '#ffffff',
    description: '社交资讯平台',
  },
  {
    domains: ['douyin.com', 'tiktok.com'],
    name: '抖音',
    slug: 'tiktok',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '短视频平台',
  },
  {
    domains: ['xiaohongshu.com'],
    name: '小红书',
    slug: 'xiaohongshu',
    bgColor: '#ff2442',
    fgColor: '#ffffff',
    description: '生活方式分享社区',
  },
  {
    domains: ['douban.com'],
    name: '豆瓣',
    slug: 'douban',
    bgColor: '#007722',
    fgColor: '#ffffff',
    description: '书影音评分与讨论社区',
  },
  {
    domains: ['taobao.com'],
    name: '淘宝',
    slug: 'taobao',
    bgColor: '#ff5000',
    fgColor: '#ffffff',
    description: '综合网上购物平台',
  },
  {
    domains: ['youtube.com', 'youtu.be'],
    name: 'YouTube',
    slug: 'youtube',
    bgColor: '#ff0000',
    fgColor: '#ffffff',
    description: '全球视频分享平台',
  },
  {
    domains: ['x.com', 'twitter.com'],
    name: 'X',
    slug: 'x',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: '实时资讯与社交网络',
  },
  {
    domains: ['reddit.com'],
    name: 'Reddit',
    slug: 'reddit',
    bgColor: '#ff4500',
    fgColor: '#ffffff',
    description: '全球兴趣讨论社区',
  },
  {
    domains: ['twitch.tv'],
    name: 'Twitch',
    slug: 'twitch',
    bgColor: '#9146ff',
    fgColor: '#ffffff',
    description: '游戏与互动直播平台',
  },
  {
    domains: ['spotify.com'],
    name: 'Spotify',
    slug: 'spotify',
    bgColor: '#1db954',
    fgColor: '#ffffff',
    description: '流媒体音乐平台',
  },
  {
    domains: ['netflix.com'],
    name: 'Netflix',
    slug: 'netflix',
    bgColor: '#000000',
    fgColor: '#e50914',
    description: '在线影视流媒体',
  },
  {
    domains: ['apple.com'],
    name: 'Apple',
    slug: 'apple',
    bgColor: '#000000',
    fgColor: '#ffffff',
    description: 'Apple 官方网站',
  },
  {
    domains: ['wikipedia.org'],
    name: '维基百科',
    slug: 'wikipedia',
    bgColor: '#ffffff',
    fgColor: '#000000',
    description: '自由的百科全书',
  },
  {
    domains: ['steampowered.com', 'steamcommunity.com'],
    name: 'Steam',
    slug: 'steam',
    bgColor: '#171a21',
    fgColor: '#ffffff',
    description: 'PC 游戏发行平台',
  },
] as const

/**
 * 按主机名匹配品牌库：先精确匹配（含去 www.），再按最长域名后缀匹配
 * 例如 mail.google.com 优先命中 Gmail，而 www.google.com 命中 Google
 */
export function findBrandByHostname(hostname: string): BrandSiteEntry | undefined {
  const clean = hostname.toLowerCase().trim().replace(/^www\./, '')
  if (!clean) return undefined

  let bestMatch: BrandSiteEntry | undefined
  let bestLen = 0

  for (const entry of BRAND_CATALOG) {
    for (const domain of entry.domains) {
      const normalized = domain.toLowerCase()
      const isExact = clean === normalized
      const isSubdomain = clean.endsWith(`.${normalized}`)
      if (isExact || isSubdomain) {
        const score = isExact ? normalized.length + 1000 : normalized.length
        if (score > bestLen) {
          bestLen = score
          bestMatch = entry
        }
      }
    }
  }

  return bestMatch
}

export function findBrandByUrl(rawUrl?: string): BrandSiteEntry | undefined {
  if (!rawUrl) return undefined
  const trimmed = rawUrl.trim()
  if (!trimmed) return undefined
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    return findBrandByHostname(new URL(withScheme).hostname)
  } catch {
    return undefined
  }
}
