# 隐私政策 / Privacy Policy

> **适用产品 / Applies to**：`itabs · 个人网址导航起始页`（Microsoft Edge / Chrome / Firefox 浏览器扩展及 Web / PWA 版本）
> **生效日期 / Effective Date**：2026-12-17
> **最后更新 / Last Updated**：2026-12-17
> **快速跳转 / Quick Jump**：[简体中文](#简体中文) · [English](#english)

---

## 简体中文

感谢您使用 **itabs · 个人网址导航起始页**（以下简称“itabs”或“本扩展”）。我们高度重视您的隐私与数据安全。本隐私政策旨在清晰说明 itabs 如何访问、处理与存储数据。

### 1. 核心隐私承诺

- **本地优先、零开发者服务器存储**：itabs 没有账号系统，也没有开发者后端数据库。您的分组、网址、小组件内容、外观设置、壁纸与同步凭据均**仅保存在您自己的浏览器本机**。
- **不收集、不出售、不共享个人数据**：我们不会收集您的个人身份信息、浏览历史、网页正文或使用行为数据，不会向任何第三方出售或出租您的数据，也不包含任何广告、统计分析或遥测埋点代码。
- **不注入网页脚本**：本扩展不声明 `content_scripts`，不会向您浏览的任何网页注入脚本，也不会读取或修改网页 DOM 内容。

### 2. 扩展权限与数据使用说明

| 权限 / 能力 | 用途说明 | 是否上传开发者服务器 |
| --- | --- | --- |
| `activeTab` | 仅在您主动点击工具栏扩展图标打开“收藏到 itabs”弹窗时，读取当前活动标签页的标题与网址，用于预填收藏表单。不会在后台访问其他标签页。 | 否 |
| `contextMenus` | 在网页和链接的右键菜单中添加“收藏当前页面到 itabs”和“收藏此链接到 itabs”。点击后仅读取目标网址与标题（或选中文本）并写入本机暂存队列。 | 否 |
| `storage`（`storage.local`） | 仅在本机暂存由右键菜单或弹窗收藏产生的待处理链接队列（最多 30 条），新标签页读取并入库后立即清除。 | 否 |
| `favicon` | 在 Chromium 浏览器（Chrome / Edge）中读取浏览器本地已缓存的站点图标，用于展示导航图标（支持局域网/内网站点），不发起额外网络请求。 | 否 |
| `bookmarks`（可选权限） | 默认不申请。仅在您主动点击“导入浏览器书签”并明确授权后，一次性读取书签目录、标题与网址用于本地导入，不会修改、删除或上传书签。 | 否 |
| `host_permissions`（`http://*/*`、`https://*/*`） | 仅用于扩展自身页面与后台 Service Worker 发起的数据请求：抓取您主动添加站点的标题/描述/图标、获取公开数据源（壁纸/天气/搜索联想/节假日），以及连接您自行配置的 WebDAV 服务器。 | 否 |
| 地理位置（浏览器定位） | 仅在您在天气小组件中主动点击定位并授予浏览器位置权限时读取经纬度，仅用于向第三方天气接口查询当地天气，不落库、不上传开发者服务器。 | 否 |

### 3. 本地存储的数据

以下数据仅保存在您当前设备的浏览器存储空间内：

- **`localStorage`**：
  - 网址导航工作区数据（分组、网址、文件夹、自定义上传图标压缩后的 Data URL、搜索引擎配置、外观与布局设置、桌面小组件数据如倒数日/待办/备忘录/日历/天气城市等）；
  - 搜索历史记录、必应每日壁纸缓存、每日一言缓存、年度节假日缓存；
  - 您可选填写的 **WebDAV 服务器地址与凭据**、**和风天气 API Key 与 API Host**（上述凭据与 Key 仅存本机，**绝不会**写入 `.itabdata` 导出备份文件）。
- **`IndexedDB`**：
  - 您自行上传的本机壁纸（最多 7 张）；
  - 扩展模式下的站点图标缓存（命中缓存 30 天、未命中缓存 12 小时）。
- **`chrome.storage.local`**：
  - 右键/弹窗一键收藏的临时待处理队列。

### 4. 网络请求与第三方服务

为提供核心导航与小组件功能，itabs 会在浏览器端按需向以下服务发起网络请求（扩展模式由浏览器直接请求，不经过开发者服务器）：

1. **您主动添加的站点**：获取站点 `<title>`、`<meta name="description">` 及站点图标（`favicon` / `apple-touch-icon`）。
2. **图标服务**：品牌矢量图标来自 `cdn.simpleicons.org` / `cdn.jsdelivr.net`；当目标站点及浏览器本地缓存均无法获取图标时，按需向公开 Favicon 兜底服务（`icons.duckduckgo.com`、`www.google.com/s2/favicons`、`favicon.im`）仅发送目标站点域名以获取图标。
3. **每日壁纸**：必应每日壁纸接口（`cn.bing.com`）。
4. **搜索联想（可选）**：当您在搜索框输入关键词且未关闭联想时，按您当前选择的搜索引擎向 `api.bing.com`、`suggestion.baidu.com` 或 `suggestqueries.google.com` 发送输入词。
5. **天气与空气质量**：默认使用 Open-Meteo（`api.open-meteo.com`、`air-quality-api.open-meteo.com`、`geocoding-api.open-meteo.com`）；仅当您自行填入和风天气 API Key 时，才会向和风天气（`devapi.qweather.com`、`geoapi.qweather.com` 或您自定义的 API Host）发起请求。
6. **法定节假日数据**：从 `holiday-cn` 静态数据镜像（`cdn.jsdelivr.net`、`gcore.jsdelivr.net`、`fastly.jsdelivr.net`、`raw.githubusercontent.com`）获取年度调休 JSON。
7. **每日一言（可选）**：从 `card.gudong.site` 获取随机短句，可在设置中关闭显示。
8. **WebDAV 跨设备同步（可选）**：仅在您主动填写 WebDAV 服务器地址、账号与密码后启用。扩展版直接与您指定的 WebDAV 服务器通信；Web 自部署版默认经由部署方无状态 Cloudflare Worker 转发（固定响应 `Cache-Control: no-store`，不落盘、不缓存），也可关闭代理直连。

上述第三方服务均受其各自隐私政策约束。

### 5. 数据控制与删除

您对本机数据拥有完全控制权，可随时：

- 在「设置 → 备份与恢复」中导出 `.itabdata` 文件备份您的数据，或按需重置外观 / 图标与分组；
- 在「设置」中随时清除 WebDAV 同步凭据或和风天气 API Key；
- 在浏览器扩展管理页面撤销可选权限（如 `bookmarks`）或清除扩展存储数据；
- 卸载本扩展将由浏览器自动移除扩展源下存储的全部本地数据。

### 6. 儿童隐私

本产品并非面向 13 岁以下儿童设计，也不会主动收集任何个人身份信息。

### 7. 本政策的更新

如因功能调整或合规要求需要更新本隐私政策，我们将在本页面发布最新版本并更新顶部的“最后更新”日期。

### 8. 联系我们

如果您对本隐私政策或数据安全有任何疑问，请通过以下方式联系我们：

- **电子邮箱**：<ifoolings@outlook.com>
- **项目地址 / Issues**：<https://github.com/imaping/itabs/issues>

---

## English

Thank you for using **itabs** (`itabs · 个人网址导航起始页`, the browser extension for Microsoft Edge, Chrome, and Firefox, as well as the Web/PWA version). We value your privacy. This Privacy Policy explains how itabs accesses, processes, and stores information.

### 1. Core Privacy Principles

- **Local-First, No Developer Server Storage**: itabs has no user account system and no developer-hosted backend database. All of your groups, links, widget data, appearance preferences, wallpapers, and sync credentials are stored **exclusively on your local device**.
- **No Collection, Sale, or Sharing of Personal Data**: We do not collect personally identifiable information, browsing history, webpage contents, or usage analytics. We never sell or share user data with third parties, and we include no ads, trackers, or telemetry.
- **No Content Script Injection**: The extension declares no `content_scripts`. It does not inject scripts into webpages you visit and does not read or modify webpage DOM content.

### 2. Extension Permissions & Data Usage

| Permission / Capability | Purpose | Sent to Developer Servers? |
| --- | --- | --- |
| `activeTab` | Accessed only when you click the toolbar icon to open the "Save to itabs" popup, solely to pre-fill the current active tab's URL and title. The extension never accesses other tabs in the background. | No |
| `contextMenus` | Adds "Save current page to itabs" and "Save link to itabs" items to the browser context menu. When clicked, only the target URL and title (or selected text) are queued locally. | No |
| `storage` (`storage.local`) | Temporarily queues links saved via the context menu or popup on your local device (up to 30 items) until consumed and immediately cleared by the new tab page. | No |
| `favicon` | Uses the browser's built-in `_favicon` cache on Chromium browsers (Chrome / Edge) to display site icons (including intranet/LAN URLs) without making extra network requests. | No |
| `bookmarks` (Optional) | Not requested on installation. Requested only when you explicitly click "Import Browser Bookmarks" to read bookmark folders, titles, and URLs for one-time local import. Bookmarks are never modified, deleted, or uploaded. | No |
| `host_permissions` (`http://*/*`, `https://*/*`) | Used solely by the extension's own pages and background Service Worker to fetch metadata/icons for websites you add, retrieve public data feeds (wallpapers, weather, search suggestions, holidays), and sync with your self-configured WebDAV server. | No |
| Geolocation (Browser API) | Used only when you explicitly trigger location detection in the Weather widget and grant browser permission. Coordinates are sent directly to the weather provider to fetch local forecasts and are never stored on developer servers. | No |

### 3. Locally Stored Data

All user data remains inside your browser's local storage on your device:

- **`localStorage`**:
  - Workspace data (groups, bookmarks/links, folders, compressed Data URLs of custom uploaded icons, search engine settings, layout/theme preferences, and widget data such as countdowns, to-dos, memos, calendar, and weather city);
  - Search history and short-lived caches for Bing daily wallpapers, daily quotes, and public holiday calendars;
  - Optional **WebDAV server settings/credentials** and optional **QWeather API Key / API Host** (stored strictly locally and **excluded** from `.itabdata` backup exports).
- **`IndexedDB`**:
  - User-uploaded local wallpapers (up to 7 images);
  - Extension-mode site icon cache (30-day TTL for hits, 12-hour TTL for misses).
- **`chrome.storage.local`**:
  - Temporary pending-link queue from quick-save actions.

### 4. Network Requests & Third-Party Services

To deliver navigation and widget features, the extension communicates directly from your browser with the following services (without passing through any developer backend):

1. **User-Added Websites**: Fetches `<title>`, `<meta name="description">`, and site icons (`favicon` / `apple-touch-icon`) for URLs you add.
2. **Icon Services**: Brand vector icons from `cdn.simpleicons.org` / `cdn.jsdelivr.net`; if a site's own icon and the browser cache are unavailable, only the target hostname is requested from public favicon fallback services (`icons.duckduckgo.com`, `www.google.com/s2/favicons`, `favicon.im`).
3. **Daily Wallpapers**: Bing daily wallpaper feed (`cn.bing.com`).
4. **Search Suggestions (Optional)**: Sends search box input to the selected search engine (`api.bing.com`, `suggestion.baidu.com`, or `suggestqueries.google.com`) unless disabled.
5. **Weather & Air Quality**: Uses Open-Meteo by default (`api.open-meteo.com`, `air-quality-api.open-meteo.com`, `geocoding-api.open-meteo.com`). Only when you provide your own QWeather API Key are requests sent to QWeather (`devapi.qweather.com`, `geoapi.qweather.com`, or your custom QWeather API Host).
6. **Public Holiday Data**: Fetches static annual holiday JSON from `holiday-cn` mirrors (`cdn.jsdelivr.net`, `gcore.jsdelivr.net`, `fastly.jsdelivr.net`, `raw.githubusercontent.com`).
7. **Daily Quote (Optional)**: Fetches a random quote from `card.gudong.site` (can be turned off in settings).
8. **WebDAV Sync (Optional)**: Enabled only if you configure your own WebDAV server and credentials. The browser extension connects directly to your chosen WebDAV server. In self-hosted Web deployments, requests may optionally be proxied through the host's stateless Cloudflare Worker (`Cache-Control: no-store`, no persistence or caching).

Any interaction with third-party services is governed by their respective privacy policies.

### 5. Your Control & Data Deletion

You remain in full control of your data at all times:

- Export a `.itabdata` backup or reset settings/links anytime under **Settings → Backup & Restore**;
- Clear stored WebDAV credentials or QWeather API Keys anytime in **Settings**;
- Revoke optional permissions (such as `bookmarks`) or clear site/extension data via your browser settings;
- Uninstalling the extension automatically deletes all locally stored extension data.

### 6. Children's Privacy

itabs is not directed to children under 13 and does not knowingly collect any personal information from anyone.

### 7. Changes to This Policy

We may update this Privacy Policy from time to time to reflect feature or compliance updates. Any changes will be posted on this page with an updated "Last Updated" date.

### 8. Contact Us

If you have any questions or concerns regarding this Privacy Policy, please contact us:

- **Email**: <ifoolings@outlook.com>
- **GitHub Issues**: <https://github.com/imaping/itabs/issues>
