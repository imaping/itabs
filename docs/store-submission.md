# 浏览器扩展商店（Edge Add-ons / Chrome Web Store）提交文案

> 适用于 `dist-extension/chrome`（Edge / Chrome / Brave 等 Chromium 浏览器）。
> 清单来源：`extension/manifest.ts`；提交前请以构建产物 `dist-extension/chrome/manifest.json` 为准。
>
> | 字段 | 当前值 |
> | --- | --- |
> | name | itabs · 个人网址导航起始页（`__MSG_extName__`，由 `_locales` 提供） |
> | default_locale | zh_CN（`_locales/zh_CN`、`_locales/en`） |
> | version | 见 `package.json`（当前 1.0.1） |
> | permissions | activeTab, storage, contextMenus, favicon |
> | optional_permissions | bookmarks（用户主动点击「导入书签」时才申请） |
> | host_permissions | `http://*/*`, `https://*/*` |
>
> 每个文本框上限 1000 字符，下列文案均已控制在限制内。

---

## 1. 单一用途描述

```
itabs 是一个「新标签页网址导航起始页」扩展，唯一用途是：把浏览器新标签页替换为可自定义的个人网址导航页，并让用户把当前网页或链接一键收藏到该导航页中。

具体包括：
1. 接管新标签页，展示用户自己的分组、网址图标与壁纸；
2. 通过工具栏弹窗和网页右键菜单，把当前页面或右键指向的链接快速收藏进导航页；
3. 所有数据仅保存在用户本机，并可选择通过用户自建的 WebDAV 服务在设备间同步。

扩展不注入或修改任何网页内容，不采集浏览历史，不含广告、统计埋点与远程代码，也不把用户数据上传到开发者服务器。
```

---

## 2. 权限理由

### 2.1 activeTab 理由

```
用户点击工具栏图标打开「收藏到 itabs」弹窗时，扩展需要读取当前标签页的网址和标题，用于预填收藏项的名称与链接。activeTab 仅在用户主动点击扩展图标或使用扩展右键菜单时，临时授予当前标签页的访问权，是完成「一键收藏当前页面」所需的最小权限；扩展不会在后台访问其他标签页，也不读取网页正文内容。
```

代码出处：`src/utils/extension.ts`（`getCurrentActiveTab`）→ `tabs.query({ active: true, currentWindow: true })`。

### 2.2 storage 理由

```
用于在浏览器本地暂存扩展运行数据：右键菜单或弹窗收藏后产生的待处理链接队列（itabs_ext_pending_links_v1，最多 30 条，由新标签页读取后立即清除），以便在不打开新标签页时也不丢失收藏操作。数据全部存放在本机 storage.local 中，不上传、不同步到任何服务器。
```

代码出处：`src/extension/background.ts`（`enqueueLink`）、`src/utils/extension.ts`（`consumePendingLinks`）。

> 说明：新标签页的主体数据（分组、网址、图标、设置、壁纸）存于扩展自身来源的 `localStorage` / `IndexedDB`，不属于 `storage` 权限范围，无需在理由中展开，但可在隐私政策中一并说明。

### 2.3 contextMenus 理由

```
扩展需要在网页和链接的右键菜单中各添加一个菜单项（“收藏当前页面到 itabs” / “收藏此链接到 itabs”），让用户不离开当前页面就能把该页面或链接加入自己的导航页。菜单项仅在扩展安装或更新时创建一次，点击后只把网址和标题写入本地队列并显示 ✓ 角标提示。
```

代码出处：`src/extension/background.ts`（`registerContextMenus`、`onClicked`、`flashSuccessBadge`）。

### 2.4 favicon 理由

```
用于在导航页中为用户的网址显示站点图标。扩展优先通过 Chrome/Edge 原生 _favicon 接口（chrome-extension://<id>/_favicon/?pageUrl=...&size=128）读取浏览器本地已缓存的图标，该接口只读取浏览器自身的 favicon 缓存，不发起网络请求、不访问网页内容，也是唯一能覆盖局域网/内网地址（如 NAS、路由器后台）图标的方式；获取失败时才回退到公开图标服务或站点根域名的 favicon 链接。
```

代码出处：`src/utils/extension.ts`（`getBrowserFaviconUrl`）、`src/utils/extensionIcon.ts`（图标解析链：品牌矢量库 → 站点 HTML 探测 → 原生 `_favicon` → IndexedDB 缓存）。

### 2.5 主机权限理由（`http://*/*`、`https://*/*`）

```
itabs是用户自定义的导航页，用户可以添加任意网址、也可以填写任意自建 WebDAV 服务地址，因此扩展必须在用户添加的站点与服务器上发起跨域请求。这些主机权限仅用于扩展自身页面（新标签页）与后台 Service Worker 发起的 fetch，用途限定为：
1. 抓取用户所添加站点的标题、描述与 favicon 候选地址，用于自动填充收藏信息；
2. 获取必应每日壁纸（cn.bing.com/HPImageArchive.aspx）、搜索联想（api.bing.com、suggestion.baidu.com、suggestqueries.google.com）、天气与空气质量（api.open-meteo.com，以及仅在用户自行填写 Key 后才会请求的和风天气接口 devapi.qweather.com 或用户自定义的 *.qweatherapi.com）、节假日数据与品牌矢量图标（cdn.jsdelivr.net、cdn.simpleicons.org）；
3. 连接并使用用户自行配置的 WebDAV 服务器（如坚果云 dav.jianguoyun.com、Nextcloud、Alist、局域网 NAS，含 http 明文内网地址）进行数据同步。

扩展不声明 content_scripts，不向任何页面注入脚本，不读取或修改网页 DOM，也不收集浏览记录；若无上述任意站点与自建服务器的访问能力，核心的「收藏任意网站」和「跨设备同步」功能将无法工作。
```

> **可选最小化方案**：若审核反馈主机权限过宽，可改为 `optional_host_permissions`，在用户添加站点 / 配置 WebDAV 时动态申请。注意这需要改动 `extension/manifest.ts` 与图标抓取、WebDAV 同步的调用路径，且动态授权会降低自动抓取图标的成功率（用户拒绝授权即失效）。当前实现依赖静态主机权限。

---

## 3. 是否使用远程代码

**应选择：「否，我没有使用远程代码」** —— 提交表单中不要选「是」，否则会触发额外的远程代码说明与更严格审核。

核查结论：

- 所有 JavaScript 均在构建阶段打包进 `dist-extension/chrome/*.js`，运行时无 `eval`、`new Function`、`importScripts`、远程 `<script src>`；
- `src/utils/calc.ts` 为手写递归下降解析器，注释明确「安全的无 eval 数学表达式解析器」；
- 运行时仅下载数据类资源：JSON（天气、空气质量、节假日、搜索联想）、图片（必应壁纸）、SVG（品牌图标，作为图片渲染，不执行其中脚本）；
- Service Worker（`background.js`）同样为本地打包模块（`type: "module"`），不加载外部脚本。

若表单已选「是」或必须补充理由，使用：

```
扩展不执行任何远程代码。所有 JavaScript 均随扩展包一同打包并在本地执行，未使用 eval、new Function、importScripts 或任何远程脚本加载方式。运行时仅通过网络获取数据类资源：JSON 数据（天气、节假日、搜索联想）、图片资源（必应壁纸）与 SVG 图标（作为 <img> 图片渲染，不解析执行其中脚本），不存在远程代码下载与执行路径。
```

---

## 4. 其他表单项建议

### 4.1 数据用途 / 数据收集声明

建议勾选「不出售数据」「不将数据用于与核心功能无关的用途」，并按实际情况声明：

- **不收集**：个人身份信息、健康信息、财务与支付信息、认证信息（用户可选填写的和风天气 API Key 仅保存在本机，仅用于直接向和风天气接口发起请求，不回传开发者）、个人通信、位置（天气经纬度仅由用户手动选择城市或浏览器本地获取后直接请求天气接口，不落库、不上传开发者服务器）、网页浏览历史、用户活动数据（无任何埋点）。
- **本地存储**：分组、网址、图标（含用户上传图片压缩后的 Data URL）、外观设置、组件数据（倒数日/日历/天气城市）、可选的和风天气 API Key 与 API Host（`localStorage`，不入备份文件）、本机壁纸（IndexedDB）。
- **用户主动发起的网络请求**：用户添加站点的图标/元信息、公开天气与节假日接口（及用户自行配置 Key 后的和风天气接口）、必应壁纸、搜索联想，以及**仅由用户自行配置**的 WebDAV 服务器（凭据仅存本机）。
- **无账号体系、无开发者后端数据库**；Cloudflare Worker 仅提供网站静态托管与无状态转发（不落盘、不缓存、带 SSRF 拦截）。

### 4.2 隐私政策 URL

- **GitHub 托管地址**：`https://github.com/imaping/itabs/blob/main/PRIVACY.md`（仓库源文件见根目录 `PRIVACY.md`，含中英双语说明、权限与第三方接口清单、联系方式 `ifoolings@outlook.com`）。
- 在 Edge Partner Center 提交时，请确保 **Properties（属性）** 及 **Store listings（商店列表）** 下各语言条目中的 **Privacy policy URL** 均已填写此链接。

### 4.3 权限清单对照（供自检）

| 清单字段 | 值 | 是否必需 | 用途摘要 |
| --- | --- | --- | --- |
| permissions | `activeTab` | 必需 | 弹窗读取当前标签页标题/网址 |
| permissions | `storage` | 必需 | 本地待收藏链接队列 |
| permissions | `contextMenus` | 必需 | 右键「收藏当前页面 / 收藏此链接」 |
| permissions | `favicon` | 必需（Chromium） | 原生 `_favicon` 本地图标缓存；Firefox 构建已剔除 |
| optional_permissions | `bookmarks` | 可选 | 用户点击导入时才申请 |
| host_permissions | `http://*/*`、`https://*/*` | 必需 | 任意用户站点图标/元信息抓取、公开数据接口、用户自建 WebDAV |
| chrome_url_overrides | `newtab` | 必需 | 核心单一用途：接管新标签页 |

---

## 5. 商店列表素材（备用）

- **名称**：itabs · 个人网址导航起始页
- **简短描述（≤132 字符）**：免服务端、本地优先的新标签页网址导航，支持分组图标、小组件、一键收藏、浏览器书签导入与 WebDAV 跨设备同步。
- **分类**：生产力工具（Productivity）
- **语言**：中文（简体），可补充英文
- **截图建议**：① 新标签页整体（分组 + 图标 + 时钟/天气）② 搜索与联想 ③ 一键收藏弹窗 ④ 右键收藏 ⑤ 设置中的备份/WebDAV ⑥ 小组件商店
- **单一用途一句话**：把新标签页变成可自定义的个人网址导航页，并支持一键收藏当前网页。

---

## 6. 商店语言识别（为什么只显示「英语（美国）」）

Partner Center 的语言列表**不是从 manifest 的 name/description 文本推断的**，而是扫描扩展包内的 `_locales/<lang>/messages.json` 目录。改造前包里没有 `_locales`，也没有 `default_locale`，因此被判定为只有默认语言（英语（美国））；列表里扩展名显示为中文，只是因为硬编码中文字符串被原样渲染，与语言识别无关。

当前仓库已接入 i18n：

| 文件 | 作用 |
| --- | --- |
| `extension/_locales/zh_CN/messages.json` | 中文文案（`default_locale` 对应语言） |
| `extension/_locales/en/messages.json` | 英文文案 |
| `extension/manifest.ts` | `default_locale: 'zh_CN'`；`name` / `description` / `action.default_title` 改为 `__MSG_*__` |
| `vite.config.extension.ts` | 构建时递归复制 `extension/_locales` 到 `dist-extension/<target>/_locales` |
| `src/extension/background.ts` | 右键菜单标题通过 `chrome.i18n.getMessage()` 读取，失败时回退中文 |
| `src/extension/popup/main.ts` | 弹窗标题按浏览器语言本地化 |

重新执行 `pnpm build:ext` 后，产物中应包含 `_locales/zh_CN/messages.json` 与 `_locales/en/messages.json`，`manifest.json` 中应出现 `"default_locale": "zh_CN"`。上传新包后 Partner Center 会同时列出「中文（简体）」和「英语（美国）」，此时再分别补全两个语言的列表信息与截图即可。

注意事项：

- `_locales` 目录名必须合法（`en`、`zh_CN`），且 `default_locale` 对应目录必须存在，否则 Chrome / Edge 会拒绝加载扩展；
- 修改 `name` / `description` 文案时需同时改 `_locales` 里的两个语言文件，不能直接改回硬编码字符串；
- Firefox 构建同样支持 `_locales` 与 `__MSG_` 占位符，无需额外处理。
