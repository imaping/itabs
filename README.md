# itabs · 支持浏览器插件与 Cloudflare 自部署的本地优先网址导航起始页

参考 `go.itab.link` 打造的开箱即用网址导航应用，基于 **Vue 3 + Pinia + Tailwind CSS v4 + Hono**，一套代码同时支持 **Cloudflare Workers 自部署（Web / PWA）** 与 **浏览器插件（Chrome / Edge / Firefox Manifest V3）**。

**零数据库、零对象存储、零账号体系**：所有用户数据（设置、分组、网址、压缩自定义图标、倒数日等小组件数据、本机壁纸）全部保存在本地；Cloudflare 仅提供网站静态托管与无状态边缘代理接口，而浏览器插件模式完全免服务端即可独立运行，两者通过 `.itabdata` 备份与 WebDAV 同步完全互通。

## 核心特性

- **开箱即用、天然多用户**：访问即直接自定义主页，无需配置数据库或管理密码，每位访客拥有独立的本地存储空间。
- **分层本地存储架构**：
  - **`localStorage`**：实时持久化设置、分组、网站列表、搜索配置与倒数日/日历/天气等小组件数据，首屏 0ms 渲染；
  - **自定义上传图标**：前端自动等比压缩至 `128×128` 紧凑 Data URL，可直接随导出备份与未来 WebDAV 跨设备迁移；
  - **`IndexedDB` 本机壁纸库**：对标 `go.itab.link`，支持本机上传最多 7 张高清壁纸（离线秒开、仅存本机、不随导出文件膨胀）。
- **备份恢复与 WebDAV 跨设备同步**：
  - 对标 `go.itab.link` 支持按模块勾选导出 `.itabdata` 备份文件（网站图标与分组 / 小组件数据 / 外观设置 / 搜索引擎）与导入恢复；
  - 支持直接导入 Chrome / Edge / Firefox 导出的 `bookmarks.html` 书签；
  - 支持拆分重置（仅重置外观设置 / 仅重置图标与分组）；
  - 内置 **WebDAV 跨设备同步**（支持坚果云、Alist、Nextcloud 及自建 NAS）：默认通过无状态 Worker 转发解决跨域（含 SSRF 拦截与不落盘/不缓存保障），也可关闭代理改为浏览器直连局域网 NAS；凭据仅保存在本机，支持变更后自动防抖上传。
- **网址导航与视觉体验**：
  - 左侧多分组（拖拽排序、滚轮切组、`Alt+1~9` 快捷键）、混排网格（`1×1` / `2×1` / `1×2` / `2×2` / `4×2`）、文件夹同样支持全套尺寸（`1×1` 为 2×2 四宫格预览，更大尺寸显示 3 / 7 / 8 个子图标且可直接点击打开，对齐 go.itab.link）、拖拽合并文件夹、右键菜单「自由布局 / 自动整理」一键切换（自由布局下图标保留自定义坐标、可留白摆放）、`Ctrl+K` 全局快搜；
  - 聚合搜索（内置主流与 AI 引擎、`Tab` 切引擎、搜索联想、实时计算器）、数字时钟（含农历）、极简模式、PWA 离线安装。

---

## 本地开发

```bash
pnpm install
pnpm dev
```

无需创建 D1 / KV / R2，也无需配置 `.dev.vars` 即可直接运行（如需使用和风天气替代默认免费 Open-Meteo，可参考 `.dev.vars.example`）。

---

## 一键部署到 Cloudflare

```bash
npx wrangler login
pnpm deploy
```

无需初始化任何数据库或存储桶，执行 `pnpm deploy` 即可完成上线，并可在 Cloudflare 控制台绑定自定义域名。

---

## 浏览器插件构建与安装（Manifest V3）

浏览器插件模式无需任何 Cloudflare 后端即可独立运行，内置以下原生扩展能力：

- **新标签页接管**：打开新标签页即进入 `itabs`，支持 `chrome://` / `edge://` 等浏览器内置页快捷入口；
- **免服务端直连**：自动直连必应每日壁纸、搜索联想、Open-Meteo 天气、节假日数据、站点元信息抓取与 WebDAV 同步（无 CORS 限制，坚果云与局域网 NAS 均可直连）；
- **本地持久图标缓存**：结合共享品牌矢量库（Simple Icons 留白包装）、站内高清图标、Chrome `_favicon` 与 IndexedDB 30 天持久缓存，二次打开零等待；
- **工具栏一键收藏弹窗 & 网页右键收藏**：点击扩展图标或在任意网页/链接上右键即可快速收藏到 `itabs`，并与已打开的新标签页实时同步；
- **一键直导浏览器书签**：按需申请可选 `bookmarks` 权限，免导出 HTML 直接读取当前浏览器书签目录。

### 多语言（i18n）说明

扩展清单通过 `extension/_locales/` 提供中英双语：`default_locale` 为 `zh_CN`，`name` / `description` / `action.default_title` 使用 `__MSG_*__` 占位符，右键菜单与弹窗标题通过 `chrome.i18n.getMessage()` 读取。构建时会自动把 `_locales` 复制进产物，Edge / Chrome 商店据此识别扩展支持的语言（中文（简体）+ 英语（美国））。

### 构建命令

```bash
# 构建 Chrome / Edge / Brave 等 Chromium 浏览器扩展 -> dist-extension/chrome
pnpm build:ext

# 构建 Firefox MV3 扩展 -> dist-extension/firefox
pnpm build:ext:firefox

# 开发监听构建（Chrome）
pnpm dev:ext
```

### 本地加载方式

- **Chrome / Edge**：打开 `chrome://extensions`（或 `edge://extensions`）→ 开启右上角「开发者模式」→ 点击「加载已解压的扩展程序」→ 选择 `dist-extension/chrome` 目录即可生效。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox` → 点击「临时载入附加组件」→ 选择 `dist-extension/firefox/manifest.json`。

### 自动发布到 Edge 加载项商店

已接入 Edge Add-ons Update REST API（v1.1，API Key 认证），无需再手动打包上传：

```bash
cp .env.edge.example .env.edge   # 填入 EDGE_CLIENT_ID / EDGE_API_KEY / EDGE_PRODUCT_ID
pnpm publish:edge:dry            # 只构建 + 校验 + 打包，不发请求
pnpm publish:edge                # 构建 → 校验 → 上传 → 等校验 → 确认 → 提交审核
pnpm publish:edge --bump patch --yes   # CI：提版本后直接提交
```

脚本会校验 manifest 与 `_locales` 的一致性、版本号是否与 `package.json` 同步、引用文件是否存在，并把 zip 输出为 `dist-extension/itabs-edge-v<version>.zip`。凭据获取、错误码与 CI 配置详见 [`docs/edge-publishing.md`](docs/edge-publishing.md)。
