# MyTab · 个人高颜值云同步网址导航起始页

模仿 `go.itab.link` 打造的个人自用网址导航 Web/PWA 应用，基于 **Vue 3 + Pinia + Tailwind CSS v4 + Hono**，前后端一体化部署在 **Cloudflare Workers (Static Assets) + D1 + KV + R2 + Cron Triggers**，全部能力均可运行在 Cloudflare 免费额度内。

## 核心特性

- **极简个人鉴权（公开只读 + 解锁编辑）**：无需注册账号；任何设备打开即可直接浏览和点击导航，点击左上角锁图标输入管理密码后即开启增删改、拖拽排序、R2 上传与云端自动同步（也可在 `wrangler.jsonc` 将 `ACCESS_MODE` 改为 `private` 开启全站私密锁）。
- **网址导航核心体验**：
  - 左侧多分组（支持增删改、拖拽排序、滚轮切组、`Alt+1~9` 快捷键直达）；
  - 桌面混排网格（`1×1` / `2×1` 横卡 / `2×2` 大卡、拖拽排序、拖拽图标到另一图标中心自动合并为文件夹）；
  - 文件夹九宫格预览、毛玻璃弹窗展开、内部拖拽与移出；
  - 网址录入支持 Worker 后端自动抓取 Favicon 与标题（带 KV 缓存与 SSRF 防护）、纯色文字图标、R2 自定义上传图标、精选站点库；
  - 一键导入 Chrome/Edge/Firefox 导出的 `bookmarks.html` 书签文件；
  - `Ctrl+K` / `Ctrl+F` 全局秒搜所有分组与文件夹内的书签。
- **聚合搜索与桌面视觉**：
  - 内置主流与 AI 搜索引擎、`Tab` 快捷切引擎、自定义 `%s` 引擎、搜索联想代理与实时算式计算；
  - 必应每日壁纸（Cron 定时缓存到 KV）、精选渐变/纯色、R2 自定义上传壁纸、底部实时模糊度与遮罩调节；
  - 居中数字时钟（含农历）、一键切换极简模式、PWA 离线壳缓存与桌面安装。
- **D1 云同步与灾备**：本地优先 0ms 首屏加载 + 乐观锁云端同步 + 自动/手动历史快照一键回滚 + JSON 导出/导入。

---

## 本地开发步骤

### 1. 安装依赖
```bash
pnpm install
```
> 也可使用 `npm install`。

### 2. 配置本地密钥
复制 `.dev.vars.example` 为 `.dev.vars` 并设置你的个人管理密码：
```bash
cp .dev.vars.example .dev.vars
```
编辑 `.dev.vars`：
```env
ADMIN_PASSWORD=你的强密码
JWT_SECRET=至少32位的随机字符串
```

### 3. 初始化本地 D1 数据库表
```bash
pnpm db:migrate:local
```

### 4. 启动本地全栈开发服务器（Vue 3 HMR + 本地模拟 Worker / D1 / KV / R2）
```bash
pnpm dev
```

---

## 部署到 Cloudflare

### 1. 登录 Wrangler
```bash
npx wrangler login
```

### 2. 创建 Cloudflare 存储资源
依次执行以下命令，并将返回的 ID 填入 `wrangler.jsonc` 中对应占位符：
```bash
# 创建 D1 数据库
npx wrangler d1 create my-itab-db

# 创建 KV 命名空间
npx wrangler kv namespace create CACHE

# 创建 R2 存储桶（需先在 Cloudflare 控制台开通 R2）
npx wrangler r2 bucket create my-itab-media
```

### 3. 应用线上 D1 迁移
```bash
pnpm db:migrate:remote
```

### 4. 配置线上管理密钥
```bash
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put JWT_SECRET
```

### 5. 构建并一键部署
```bash
pnpm deploy
```

部署完成后即可通过 `https://my-itab.<your-subdomain>.workers.dev` 访问，也可以在 Cloudflare 控制台为其绑定你自己的自定义域名。

> **可选：切换为全站私密模式**  
> 如需在未登录时隐藏所有书签，将 `wrangler.jsonc` 中的 `"ACCESS_MODE": "public-readonly"` 改为 `"private"` 后重新 `pnpm deploy` 即可。
