<div align="center">

<img src="public/icon.svg" width="96" height="96" alt="itabs logo" />

<h1>itabs</h1>

<p><strong>本地优先 · 零数据库 · 一套代码，两种形态</strong></p>

<p>
可一键自部署到 Cloudflare Workers，也能打包成 Chrome / Edge / Firefox 扩展的<br />
高颜值网址导航起始页
</p>

<p>
  <img src="https://img.shields.io/github/package-json/v/imaping/itabs?style=flat-square&label=version&color=6366f1" alt="version" />
  <img src="https://img.shields.io/badge/License-PolyForm_Noncommercial_1.0.0-f97316?style=flat-square" alt="License: PolyForm Noncommercial 1.0.0" />
  <img src="https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-ready-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Extension-Manifest_V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/PRs-welcome-10b981?style=flat-square" alt="PRs welcome" />
</p>

<p>
  <a href="#-下载安装">下载安装</a> ·
  <a href="#-界面预览">界面预览</a> ·
  <a href="#-核心特性">核心特性</a> ·
  <a href="#-快速开始">快速开始</a> ·
  <a href="#-快捷键">快捷键</a> ·
  <a href="#-常见问题">FAQ</a>
</p>

<img src="docs/assets/screenshots/cover.webp" alt="itabs 主界面" />

<sub>浅色主题 · 必应每日壁纸 · 混排网格与桌面小组件</sub>

</div>

> **非官方项目**：itabs 不是 iTab 官方产品。界面与交互参考 [iTab](https://go.itab.link/) 并在此基础上补齐了 **Cloudflare 自部署、浏览器扩展、WebDAV 跨设备同步** 等能力，两者数据互不相通。

## 💡 这是什么

itabs 是一个「打开浏览器新标签页就是你自己那张桌面」的网址导航起始页。基于 **Vue 3 + Pinia + Tailwind CSS v4 + Hono**，一份代码同时产出：

- **Web / PWA**：部署在 Cloudflare Workers，页面与接口都跑在边缘网络；
- **浏览器扩展**：Chrome / Edge / Brave / Firefox 的 Manifest V3 扩展，**完全不需要服务端**。

所有设置、分组、网址、压缩后的自定义图标、小组件数据与壁纸都保存在**你自己的浏览器**里：没有数据库、没有对象存储、没有账号体系，访问即用且每位访客的数据天然隔离。Cloudflare 只承担静态托管与无状态代理，不保存任何用户数据。

| | Web / PWA | 浏览器扩展 |
| --- | --- | --- |
| **部署** | Cloudflare Workers 一键部署 | 构建后本地加载 / 商店安装 |
| **数据位置** | 站点域名下的 localStorage + IndexedDB | 扩展源下的 localStorage + IndexedDB |
| **后端依赖** | 无状态 Worker（图标、天气、联想、WebDAV 代理） | 无，全部直连 |
| **适合** | 多设备、想分享给朋友 | 单机使用、零服务器成本 |

## 📥 下载安装

<p align="center">
  <a href="https://microsoftedge.microsoft.com/addons/detail/igpaibgehjkdnefkildkmhojalooobcg">
    <img src="https://img.shields.io/badge/Microsoft_Edge-%E5%AE%89%E8%A3%85%E6%89%A9%E5%B1%95-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="从 Microsoft Edge 加载项安装" />
  </a>
  <img src="https://img.shields.io/badge/Chrome-%E5%8D%B3%E5%B0%86%E4%B8%8A%E6%9E%B6-9ca3af?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome 网上应用店：即将上架" />
  <img src="https://img.shields.io/badge/Firefox-%E5%8D%B3%E5%B0%86%E4%B8%8A%E6%9E%B6-9ca3af?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox Add-ons：即将上架" />
</p>

| 浏览器 | 商店状态 | 安装方式 |
| --- | --- | --- |
| Microsoft Edge | ✅ 已上架 | [前往 Edge 加载项安装](https://microsoftedge.microsoft.com/addons/detail/igpaibgehjkdnefkildkmhojalooobcg) |
| Google Chrome | ⌛ 待上架 | 地址位已预留，可按[下方步骤](#构建浏览器扩展manifest-v3)本地加载 |
| Mozilla Firefox | ⌛ 待上架 | 地址位已预留，可按[下方步骤](#构建浏览器扩展manifest-v3)本地加载 |

> Chrome 网上应用店与 Firefox Add-ons 的地址位已预留，上架后会在这里同步更新；现在也可以直接按「构建浏览器扩展」本地安装。

## 📸 界面预览

<p align="center">
  <img src="docs/assets/screenshots/add-modal.webp" width="49%" alt="添加图标与小组件" />
  <img src="docs/assets/screenshots/widget-store.webp" width="49%" alt="小组件商店" />
</p>
<p align="center"><sub><b>添加图标与小组件</b> · 内置站点目录、实时搜索、拖入文件夹 · <b>小组件商店</b> · 多尺寸实时预览</sub></p>

<p align="center">
  <img src="docs/assets/screenshots/wallpaper.webp" width="49%" alt="壁纸库" />
  <img src="docs/assets/screenshots/quick-search.webp" width="49%" alt="全局快搜" />
</p>
<p align="center"><sub><b>壁纸库</b> · 必应每日 / 渐变 / 本机 / 在线链接 · <b>全局快搜</b> · Ctrl + K 跨分组检索</sub></p>

<p align="center">
  <img src="docs/assets/screenshots/folder.webp" width="49%" alt="文件夹弹窗" />
  <img src="docs/assets/screenshots/settings.webp" width="49%" alt="个人设置" />
</p>
<p align="center"><sub><b>文件夹</b> · 拖拽排序、拖出即移出 · <b>个人设置</b> · 外观 / 布局 / 侧边栏 / 图标 / 时钟 / 搜索 / 备份</sub></p>

<p align="center">
  <img src="docs/assets/screenshots/mobile.webp" width="24%" alt="极简模式与移动端" />
</p>
<p align="center"><sub><b>极简模式</b> · 只保留时钟与搜索，可安装为 PWA 在手机主屏使用</sub></p>

## ✨ 核心特性

### 🗂 网址导航

- **多分组侧边栏**：拖拽排序、滚轮切组、`Alt + 1~9` 快捷切换，支持左侧 / 右侧、宽度、透明度与自动隐藏。
- **混排网格**：`1×1` 图标、`2×1` 描述卡、`1×2` 竖卡、`2×2` 方卡、`4×2` 宽卡自由混排；自由布局可保留自定义坐标留白摆放，一键切回自动整理。
- **文件夹全套尺寸**：`1×1` 四宫格预览；`2×1` / `1×2` 三格；`2×2` 三个大图标 + 右下 4 个迷你图标；`4×2` 八格，子图标可直接点击打开。
- **拖拽整理**：图标拖到图标中心自动**合并为文件夹**，拖到文件夹上**移入**，拖到侧边栏分组实时跨组投放。
- **图标体系**：内置品牌矢量库（Simple Icons 留白包装）、站点 favicon 代理、扩展原生 `_favicon`、IndexedDB 持久缓存与自定义上传（自动压缩为 `128×128` 的紧凑 Data URL）。
- **全局快搜**：`Ctrl + K` 跨分组检索标题、网址、备注与分组，方向键选择、回车直达。

### 🔍 聚合搜索

- 内置 Bing、Google、百度、GitHub、秘塔 AI 等引擎，可自定义 URL 模板并随时启停。
- 输入框内按 `Tab` 轮换搜索引擎，支持搜索联想、搜索历史与实时计算器（如 `12*8+6`）。
- 搜索框高度、圆角、透明度、是否新标签页打开均可调。

### 🧮 桌面小组件

- **天气**：实时气温、体感、湿度、AQI、24 小时气温曲线与 7 日预报，支持全球城市搜索与定位。
- **日历**：拟物台历卡片 + 万年历详情，含农历、节气、传统节日、黄历指南与日期计算工具；台历卡片悬停显示上 / 下月箭头，点击箭头翻月、点击月份回到今天（仿 go.itab.link，主页滚轮仍交给桌面切组；万年历弹窗内可用滚轮翻月）。
- **倒数日**：纪念日、节日、发薪日，支持分类、周期循环、置顶与多单位换算。
- **时钟**：可自由摆放的数字时钟卡片，5 档尺寸、鸿蒙数字等 5 种字体、4 套主题、日期 / 星期 / 农历 / 12-24 小时制与字号缩放。
- **待办事项**：分组清单、优先级、截止日提醒；卡片上直接勾选完成，右键一键切换排序方式。
- **备忘录**：彩色便签墙，置顶与最近编辑两种排序，编辑自动保存到本机，卡片可一键新建便签。
- **世界时钟**：最多 6 个城市并排，基于浏览器 `Intl` 时区数据离线换算（夏令时自动生效），城市搜索与首要城市切换。
- **下一个假期**：假期余额、下一个假期倒计时、全年放假安排与请假攻略；优先在线同步 holiday-cn 官方调休年表（多源镜像），离线或该年份未发布时退回 tyme4ts 内置表与农历、节气规则推算。
- **今天吃什么**：按早餐 / 午餐 / 晚餐 / 夜宵从自定义候选池随机抽取，避免连续重复并记录抽取历史。
- **组件引擎**：天气 / 日历 / 倒数日全部走统一的 `WidgetDefinition` 协议，支持 5 档尺寸、右键配置、跨组移动与「组件商店」实时预览；也可按 [开发指南](src/widgets/README.md) 注册自己的小组件。
- 底部每日一言、数字时钟（农历 / 24 小时制 / 多种数字字体）可独立开关。

### 🎨 外观与壁纸

- 浅色 / 深色 / 跟随系统，8 种主题强调色。
- 壁纸来源：必应每日（可自动更新）、8 组精选渐变、纯色、在线图片链接，以及**仅存本机 IndexedDB 的 7 张高清壁纸**。
- 壁纸模糊度与暗色遮罩可实时调节；图标尺寸、圆角、间距、透明度、标签字号、最大宽度全部可视化调整。
- 极简模式只保留时钟和搜索；Web 端可安装为 PWA，离线缓存应用外壳与图标。

### 💾 备份、恢复与跨设备同步

- **模块化导出**：按模块勾选生成 `.itabdata` 备份 —— 网站图标与分组 / 小组件数据 / 外观与偏好 / 搜索引擎。
- **导入恢复**：支持 `.itabdata`、Chrome / Edge / Firefox 导出的 `bookmarks.html`，以及拆分重置（仅外观设置 / 仅图标与分组）。
- **WebDAV 同步**：兼容坚果云、Alist、Nextcloud 与自建 NAS。
  - 默认经无状态 Worker 转发，含 SSRF 拦截与 **不落盘、不缓存** 保障；也可关闭代理让浏览器直连局域网 NAS。
  - 凭据仅保存在本机，支持修改后自动防抖上传，Web 端与扩展端均可用。
- **多标签实时同步**：同源标签页之间通过 `storage` 事件即时刷新，不会互相覆盖。

### 🧩 浏览器扩展（Manifest V3）

- **接管新标签页**：打开新标签页即进入 itabs，`chrome://` / `edge://` 等内置页也能快速跳转。
- **免服务端直连**：必应每日壁纸、搜索联想、Open-Meteo / 和风天气、节假日数据、站点元信息与 WebDAV 同步均无 CORS 限制。
- **自带天气 Key**：扩展默认使用免 Key 的 Open-Meteo；在「个人设置 → 天气」填入自己的和风天气 `API Key`（与可选 `API Host`）即可优先使用和风数据，Key 只存在本机 `localStorage`，不写进备份文件、也不会上传任何服务器。
- **本地图标缓存**：品牌矢量库 → 站点 HTML 探测 → 浏览器原生 `_favicon` → IndexedDB 30 天持久缓存，二次打开零等待。
- **一键收藏**：工具栏弹窗收藏当前页 / 选中链接，或网页右键「收藏到 itabs」，与已打开的新标签页实时同步。
- **原生书签导入**：按需申请可选 `bookmarks` 权限，无需导出 HTML。
- **中英双语清单**：`extension/_locales/` 提供 `zh_CN` 与 `en`，符合商店语言识别规范。

### 🛠 工程化

- 静态资源 + Hono Worker 一套构建产物，**无需 D1 / KV / R2 绑定**；图标、元信息、天气、联想、节假日均走 Cloudflare Cache API。
- 前后端共享 Zod Schema（工作区、备份文件、WebDAV 配置），导入即校验，坏数据自动回退默认工作区。
- Edge 加载项自动发布：本地脚本与 GitHub Actions 均可完成「构建 → 校验 → 上传 → 等审核 → 提交」。
- 完整类型检查：`vue-tsc` + Worker 独立 tsconfig，无 `any` 逃逸式接口。

## 🚀 快速开始

**环境要求**：Node.js 22+、pnpm（版本由 `package.json` 的 `packageManager` 字段固定，推荐 `corepack enable`）。

### 本地运行（Web）

```bash
pnpm install
pnpm dev
```

打开终端输出的地址即可。无需创建 D1 / KV / R2，也无需配置 `.dev.vars`；想用和风天气替换默认的 Open-Meteo 时，参考 `.dev.vars.example` 填入 `QWEATHER_KEY` 与 `QWEATHER_API_HOST`。

### 部署到 Cloudflare Workers

```bash
npx wrangler login
pnpm deploy
```

`pnpm deploy` 会先构建静态资源再执行 `wrangler deploy`。首次部署后可在 Cloudflare 控制台绑定自定义域名。生产环境如需和风天气：

```bash
npx wrangler secret put QWEATHER_KEY
npx wrangler secret put QWEATHER_API_HOST   # 自定义 API Host，可省略
```

> 整个项目只有静态资源与无状态 Worker，没有数据库迁移、没有存储桶初始化，也不产生常驻费用。

### 构建浏览器扩展（Manifest V3）

已上架的商店版本见[下载安装](#-下载安装)；下面是从源码构建并在本地临时加载的步骤。

```bash
# Chrome / Edge / Brave 等 Chromium 浏览器 → dist-extension/chrome
pnpm build:ext

# Firefox → dist-extension/firefox
pnpm build:ext:firefox

# 开发监听构建（Chrome）
pnpm dev:ext
```

本地加载方式：

- **Chrome / Edge**：打开 `chrome://extensions`（或 `edge://extensions`）→ 开启右上角「开发者模式」→「加载已解压的扩展程序」→ 选择 `dist-extension/chrome`。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox` →「临时载入附加组件」→ 选择 `dist-extension/firefox/manifest.json`。

> 扩展运行时不经过任何后端，因此和风天气 Key 只能在扩展自己的「个人设置 → 天气」中填写（由用户自己提供）；Web 版的 Key 则只存在于部署方的服务端环境变量，两者互不影响。

### 发布到 Edge 加载项商店

已接入 Edge Add-ons Update REST API（v1.1，API Key 认证），无需手动打包上传：

```bash
cp .env.edge.example .env.edge   # 填入 EDGE_CLIENT_ID / EDGE_API_KEY / EDGE_PRODUCT_ID

pnpm publish:edge:dry            # 只构建 + 校验 + 打包，不发请求
pnpm publish:edge                # 构建 → 校验 → 上传 → 等校验 → 确认 → 提交审核
pnpm publish:edge --bump patch --yes   # CI：提版本后直接提交
```

脚本会校验 manifest 与 `_locales` 的一致性、版本号是否与 `package.json` 同步、引用文件是否存在，并将 zip 输出为 `dist-extension/itabs-edge-v<version>.zip`。凭据获取、错误码与 CI 配置详见 [docs/edge-publishing.md](docs/edge-publishing.md)。

### 常用脚本

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 启动 Web 开发服务器（Vite + Cloudflare 插件） |
| `pnpm build` | 构建 Web / PWA 静态资源 |
| `pnpm deploy` | 构建并部署到 Cloudflare Workers |
| `pnpm build:ext` | 构建 Chromium 扩展到 `dist-extension/chrome` |
| `pnpm build:ext:firefox` | 构建 Firefox 扩展到 `dist-extension/firefox` |
| `pnpm dev:ext` | 扩展开发监听构建 |
| `pnpm typecheck` | `vue-tsc` + Worker 类型检查 |
| `pnpm publish:edge` / `publish:edge:dry` | 构建、校验并发布 Edge 加载项 |
| `pnpm cf-typegen` | 生成 Cloudflare 绑定类型 |

## ⌨ 快捷键

| 快捷键 | 作用 |
| --- | --- |
| <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>K</kbd> | 打开全局快搜 |
| <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>F</kbd> | 打开全局快搜（同屏检索书签） |
| <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>G</kbd> | 打开壁纸库 |
| <kbd>Alt</kbd> + <kbd>1</kbd> ~ <kbd>9</kbd> | 切换到第 1~9 个分组 |
| <kbd>Tab</kbd> | 聚焦搜索框时轮换搜索引擎 |
| <kbd>↑</kbd> / <kbd>↓</kbd> | 搜索联想 / 快搜结果上下选择 |
| <kbd>Esc</kbd> | 关闭最上层弹窗 |
| 鼠标滚轮 | 在桌面空白处切换分组（可在设置中关闭） |
| 鼠标滚轮（万年历弹窗月历） | 翻到上一个月 / 下一个月（主页日历卡片不接管滚轮） |

## 🧱 技术栈

| 分类 | 选型 | 用途 |
| --- | --- | --- |
| 前端框架 | Vue 3.5（`<script setup>`）+ Pinia 3 | 桌面状态、工作区与弹窗交互 |
| 样式 | Tailwind CSS v4 + CSS 变量 | 主题、毛玻璃、响应式布局 |
| 构建 | Vite 6 + `@cloudflare/vite-plugin` | Web / PWA / 扩展多入口构建 |
| 边缘服务 | Hono 4 on Cloudflare Workers | 图标 / 元信息 / 天气 / 联想 / WebDAV 无状态代理 |
| 数据校验 | Zod 3 | 前后端共享 Schema、备份文件与应用缓存校验 |
| 图标 | lucide-vue-next、Simple Icons | 界面图标与品牌矢量图标库 |
| 日历 | tyme4ts | 农历、节气、干支宜忌与日期换算，并内置 2001 ~ 2027 官方调休表 |
| 假期数据 | holiday-cn（Worker 代理 / 扩展直连，多源镜像 + 分级缓存） | 逐年官方调休年表，发布后自动同步，失败与未发布分别退避，离线回退 tyme4ts |
| 工具 | @vueuse/core | 尺寸监听、本地存储等组合式工具 |

## 🗂️ 项目结构

```text
.
├─ src/                    # 前端应用（Vue 3）
│  ├─ components/
│  │  ├─ layout/           # 时钟、搜索栏、侧边栏、壁纸背景
│  │  ├─ nav/              # 网格、图标卡、文件夹卡与文件夹弹窗
│  │  ├─ modals/           # 添加、设置、壁纸库、快搜、书签导入
│  │  └─ common/           # 右键菜单、Toast、日期选择器等
│  ├─ stores/              # Pinia：工作区 / UI / 拖拽
│  ├─ widgets/             # 小组件注册表、内置组件与扩展 SDK
│  ├─ utils/               # 图标、书签、搜索、同步、PWA
│  └─ extension/           # 扩展弹窗与 background
├─ shared/                 # 前后端共享：Zod Schema、品牌库、内置站点、网格算法
├─ worker/                 # Cloudflare Workers（Hono）
│  ├─ routes/              # icon / meta / wallpaper / search / weather / calendar / webdav
│  ├─ jobs/                # 必应壁纸等定时任务
│  └─ utils/               # 边缘缓存与站点工具
├─ extension/              # Manifest V3 清单模板、_locales、扩展图标
├─ scripts/                # Edge 加载项发布脚本
├─ docs/                   # 扩展发布文档与商店提交文案
├─ public/                 # icon.svg、manifest.webmanifest、Service Worker
└─ wrangler.jsonc          # Cloudflare Workers 配置
```

## 🔐 数据、同步与隐私

**数据放在哪**

| 内容 | 存储位置 | 说明 |
| --- | --- | --- |
| 分组、网址、设置、搜索引擎、小组件配置 | `localStorage`（`itabs_workspace_cache_v1`） | 同步读写，首屏无需等待网络 |
| 自定义上传图标 | 随工作区保存（`128×128` 压缩 Data URL） | 跟随备份与 WebDAV 迁移 |
| 本机壁纸 | `IndexedDB` | 最多 7 张，不随导出或同步迁移 |
| 扩展图标缓存 | `IndexedDB`（30 天 TTL） | 仅扩展模式 |
| WebDAV 凭据 | 本机 `localStorage` | **绝不写入备份文件** |

**服务端会存什么**

不存任何用户数据。Worker 只在 Cloudflare Cache API 中缓存公开数据（站点图标、站点元信息、搜索联想、天气、节假日），按 TTL 过期；WebDAV 代理响应固定 `Cache-Control: no-store`，并逐跳校验目标主机，拦截内网地址与云元数据地址。

**怎么跨设备**

推荐配置 WebDAV 自动同步；也可以手动导出 `.itabdata` 再在另一台设备导入。清理浏览器数据会连同本地工作区一起清空，重要数据请定期备份。

## ❓ 常见问题

<details>
<summary><b>和 iTab / go.itab.link 是什么关系？</b></summary>

itabs 是独立实现的项目，不是 iTab 官方产品。界面与交互以 iTab 为参考做像素级还原，并增加了 Cloudflare 自部署、浏览器扩展与 WebDAV 同步。两者账号与数据互不相通。
</details>

<details>
<summary><b>为什么不用数据库？数据丢了怎么办？</b></summary>

itabs 定位是本地优先的起始页，使用 `localStorage` + `IndexedDB` 是为了零运维、零成本、毫秒级首屏。代价是数据跟随浏览器：清理站点数据会一并清除。建议在「设置 → 备份」定期导出 `.itabdata`，或开启 WebDAV 自动同步。
</details>

<details>
<summary><b>Web 版和扩展版的数据互通吗？</b></summary>

不直接互通。Web 版数据属于站点域名，扩展版数据属于扩展源（`chrome-extension://`），浏览器不会共享。通过 `.itabdata` 备份或 WebDAV 同步即可双向迁移。
</details>

<details>
<summary><b>可以部署到 Cloudflare 以外的地方吗？</b></summary>

Web 版依赖 `/api` 无状态代理（图标、天气、联想、WebDAV 等）。Worker 基于 Hono，理论上可以移植到任何支持 Hono 的运行时，但需要自行适配边缘缓存与静态资源托管；扩展模式则完全不需要后端，可以脱离服务器使用。
</details>

<details>
<summary><b>天气城市不对，怎么改？</b></summary>

点击天气小组件打开详情弹窗，搜索城市并保存即可；Web 版与扩展版都支持全球城市搜索。默认使用免费免 Key 的 Open-Meteo；Web 版在部署时配置服务端 `QWEATHER_KEY`、扩展版在「个人设置 → 天气」填入自己的 Key 后，会优先使用和风数据（失败自动回退 Open-Meteo）。
</details>

<details>
<summary><b>支持手机吗？</b></summary>

Web / PWA 为响应式布局，手机浏览器可正常使用并安装到主屏，极简模式体验最好。浏览器扩展仅支持桌面端 Chrome / Edge / Firefox。
</details>

## 📚 相关文档

- [隐私政策 / Privacy Policy](PRIVACY.md)
- [浏览器扩展发布与 Edge 上架指南](docs/edge-publishing.md)
- [Edge / Chrome 商店提交文案与权限说明](docs/store-submission.md)
- [小组件扩展开发指南](src/widgets/README.md)
- [数字字体资源与许可说明](src/styles/fonts/README.md)

## 🤝 参与贡献

欢迎提交 Issue 与 Pull Request。提交前建议：

1. 基于 `main` 分支创建功能分支；
2. 保持 TypeScript 类型完整，`pnpm typecheck` 通过；
3. 界面改动附上截图，数据结构改动说明迁移或兼容方式。

提交 Pull Request 即表示你同意以本项目的 PolyForm Noncommercial 1.0.0 许可证授权你的贡献。

## 🙏 致谢

- 界面与交互参考：[iTab](https://go.itab.link/)
- 开源项目：[Vue](https://vuejs.org/) · [Vite](https://vite.dev/) · [Tailwind CSS](https://tailwindcss.com/) · [Pinia](https://pinia.vuejs.org/) · [Hono](https://hono.dev/) · [Cloudflare Workers](https://workers.cloudflare.com/) · [Zod](https://zod.dev/)
- 资源与服务：[Simple Icons](https://simpleicons.org/) · [Lucide](https://lucide.dev/) · [tyme4ts](https://github.com/6tail/tyme4ts) · [Open-Meteo](https://open-meteo.com/) · [和风天气](https://www.qweather.com/) · [必应壁纸](https://www.bing.com/) · [古东卡片](https://card.gudong.site/)
- 数字字体：HarmonyOS Sans（数字子集），版权归 Huawei Device Co., Ltd. 所有，详见[字体说明](src/styles/fonts/README.md)

## 许可证

本项目采用 **[PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0)**，完整文本见 [LICENSE](LICENSE)。

| | 说明 |
| --- | --- |
| ✅ 允许 | 个人学习、研究、实验、业余项目与私人娱乐；慈善、教育、公共研究、公共安全 / 卫生、环保与政府机构的非商业使用；修改与非商业分发（需保留许可证与 Required Notice） |
| ❌ 禁止 | 任何商业用途，包括将本项目或修改版作为付费产品 / 付费服务 / SaaS 托管销售、集成进商业产品、在营利性组织内部用于商业运营，以及任何以商业利益或私人金钱报酬为目的的使用 |
| 💼 商业授权 | 如确需商业使用，请通过 [GitHub Issues](https://github.com/imaping/itabs/issues) 联系作者另行获得书面授权 |

> **注意**：PolyForm Noncommercial 1.0.0 不是 OSI 认可的开源许可证。本项目源代码公开（source-available），但**明确禁止商业使用**。如果你需要可商用的开源许可证，请勿直接复用本项目代码。

第三方图标、字体、壁纸与天气数据分别遵循其原始许可；其中 HarmonyOS Sans 数字子集的来源与授权提示见 [src/styles/fonts/README.md](src/styles/fonts/README.md)。
