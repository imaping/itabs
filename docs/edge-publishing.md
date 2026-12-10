# 自动发布到 Microsoft Edge 加载项商店（Update REST API）

> 参考文档：
> - [使用 Update REST API 更新扩展（v1.1）](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api?tabs=v1-1)
> - [REST API 参考（v1.1）](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/addons-api-reference?tabs=v1-1)

手动上传 zip 的流程已替换为脚本：`scripts/publish-edge.mjs`。

> **已上架页面**：<https://microsoftedge.microsoft.com/addons/detail/igpaibgehjkdnefkildkmhojalooobcg>
>
> Chrome 网上应用店与 Firefox Add-ons 的地址位已预留，上架后同步补充。

---

## 1. 为什么这样集成

### 1.1 API 的边界（决定了脚本能做什么）

| 能力 | 是否支持 |
| --- | --- |
| 上传新版本包到草稿提交（draft submission） | ✅ |
| 提交审核 / 查看发布状态 | ✅ |
| 创建新产品（首次上架） | ❌ 必须在 Partner Center 手动完成 |
| 修改列表元数据（名称、描述、截图、**语言条目**） | ❌ 必须在 Partner Center 手动完成 |

因此脚本定位为「**包更新流水线**」：列表信息（包括上一轮讨论的中英语言条目）只需在 Partner Center 配一次，之后每次发版都由脚本完成 构建 → 打包 → 上传 → 校验 → 提交审核。

### 1.2 认证：只做 v1.1（API Key）

v1（AAD Bearer Token）已于 **2024-12-31 停止支持**，v1.1 使用 Partner Center 生成的 API Key：

```
Authorization: ApiKey <API_KEY>
X-ClientID: <CLIENT_ID>
```

注意路径版本号仍是 `/v1/...`，v1.1 改变的是认证方式，不是 URL 前缀（官方文档、社区实现一致）。

### 1.3 端点

| 步骤 | 方法 | 路径 | 成功响应 |
| --- | --- | --- | --- |
| 上传包 | `POST` | `/v1/products/{productId}/submissions/draft/package` | `202` + `Location: {operationId}` |
| 上传状态 | `GET` | `/v1/products/{productId}/submissions/draft/package/operations/{operationId}` | `200` + `status` |
| 提交审核 | `POST` | `/v1/products/{productId}/submissions` | `202` + `Location: {operationId}` |
| 发布状态 | `GET` | `/v1/products/{productId}/submissions/operations/{operationId}` | `200` + `status` |

`status` 取值：`InProgress` / `Succeeded` / `Failed`；失败时带 `message`、`errorCode`、`errors[]`。

### 1.4 工程取舍

- **零新增依赖**：仓库没有 zip 库，脚本内置 `scripts/lib/zip.mjs`（STORE 方法 + CRC32，标准 ZIP 格式），避免为了发版引入 `archiver` / `yazl` 之类的运行时依赖，也能在 CI 里直接跑。
- **单一版本源**：manifest 的版本由 `package.json` 在构建时注入（`vite.config.extension.ts` → `buildExtensionManifest`），所以提升版本只需改 `package.json`（`--bump` 已封装）。
- **构建不经过 pnpm**：脚本用 `node node_modules/vite/bin/vite.js build ...` 调用 Vite，避开 Windows 上 `.cmd` 的 spawn 限制与 `shell: true` 的注入风险。
- **默认安全**：上传前的产物校验失败直接中止；提交审核前在交互终端二次确认，非 TTY 环境必须显式 `--yes`。
- **运行环境**：Node.js ≥ 20（依赖内置 `fetch`、`AbortSignal.timeout`、`node:crypto`），无需安装任何 zip 工具。

---

## 2. 一次性配置（Partner Center）

1. 登录 [Partner Center（Microsoft Edge 计划）](https://partner.microsoft.com/dashboard/microsoftedge/public/login)。
2. 左侧 **Microsoft Edge** → **Publish API** → 点击「启用新体验」旁的 **Enable**。
3. 点击 **Create API credentials**，等待生成完成后复制：
   - **Client ID**
   - **API Key**（只显示一次，立即保存）
4. 获取 **Product ID**：进入扩展 → 扩展概览页；或从地址栏 `/microsoftedge/{Product ID}/packages` 复制 GUID。
5. 在仓库根目录创建 `.env.edge`（已被 git 忽略）：

```bash
cp .env.edge.example .env.edge
# 或手动创建，填入：
# EDGE_CLIENT_ID=...
# EDGE_API_KEY=...
# EDGE_PRODUCT_ID=...
```

---

## 3. 使用

```bash
# 只构建 + 校验 + 打包，不发任何请求（首次接入建议先跑这个）
pnpm publish:edge:dry

# 完整流程：构建 → 校验 → 打包 → 上传 → 等待校验 → 交互确认 → 提交审核
pnpm publish:edge

# CI / 非交互：跳过确认直接提交审核
pnpm publish:edge --yes

# 只上传并等待校验通过，不提交审核
pnpm publish:edge --yes --no-publish

# 提升 patch 版本后发布（package.json 是唯一版本源）
pnpm publish:edge --bump patch --yes

# 用现有构建产物发布（已在别处构建好 dist-extension/chrome）
pnpm publish:edge --skip-build --yes

# 覆盖凭据 / 备注 / 轮询参数
pnpm publish:edge --product-id <GUID> --notes "修复新标签页图标缓存" --interval 10 --timeout 900
```

产物：`dist-extension/itabs-edge-v<version>.zip`（`dist-extension` 已被 git 忽略）。打包时会跳过 `*.zip` / `*.map` / `node_modules` / `.git` 等，因此手动留在 `dist-extension/chrome/` 里的旧 zip 不会被打进包。

### 脚本内部流程

```
读取 package.json 版本（可选 --bump 提升）
  → 构建 dist-extension/chrome（除非 --skip-build）
  → 校验产物：
      · manifest_version === 3
      · manifest.version === package.json version
      · __MSG_ 占位符 ↔ _locales/<default_locale>/messages.json 键对齐（其他语言缺失仅警告）
      · manifest 引用的 icons / popup / newtab / service_worker 文件存在
  → 打包为 zip（排除 node_modules/.git/*.map/*.zip 等）
  → POST 上传 → 202 Location → 轮询上传状态
  → （--no-publish 在此停止）
  → 交互确认（或 --yes）
  → POST 提交审核 → 202 Location → 轮询发布状态
```

退出码：`0` 成功、`1` 发布失败、`2` 缺少凭据（脚本会打印配置引导）。

---

## 4. 版本号与审核规则

- 商店要求**新包版本高于线上版本**，否则提交会失败并返回 `NoModulesUpdated`。日常发版用 `--bump patch` 即可，脚本会改写 `package.json`（记得随代码提交）。
- 同一产品在审核中时再次发布，会返回 `InProgressSubmission`，需等本次审核结束。
- 上传成功后草稿即被替换；**提交审核**才会进入人工/自动审核。`--no-publish` 适合先上传确认商店校验通过、再决定何时提交。
- 商店对包内 `manifest.json` 位置、`_locales` 完整性、权限理由等有校验；这些在脚本的产物校验阶段已覆盖结构性问题，但**权限理由与单一用途说明**仍属于 Partner Center 表单内容。

---

## 5. 错误排查

| HTTP / errorCode | 含义 | 处理 |
| --- | --- | --- |
| `401` | Client ID / API Key 无效、过期或被吊销 | 在 Publish API 页重新生成 API Key 并更新 `.env.edge` |
| `403` | 未启用 Publish API，或账号无该产品权限 | 确认已 Enable，且登录账号是扩展所有者 |
| `404` | Product ID 错误 | 复制扩展概览页的 128 位 GUID，不要用扩展 ID |
| `400` + `NoModulesUpdated` | 包版本没有提升 | `--bump patch` 后重试 |
| `InProgressSubmission` | 已有提交在审核 | 等待审核结束，或在 Partner Center 查看状态 |
| `ModuleStateUnPublishable` | 模块状态不允许发布（如已下架） | 回到 Partner Center 检查产品状态 |
| `SubmissionValidationError` | 表单/包校验失败 | 按 `errors[]` 修正，多数是权限理由、列表信息缺失 |
| `429` | 限流 | 脚本自动按 `Retry-After` 重试；仍失败则降低频率 |
| 非交互终端报「不会自动提交审核」 | 未传 `--yes` | CI 中追加 `--yes` |

审核备注格式在官方文档里有 JSON 与纯文本两种描述，脚本默认发 `{}`；带 `--notes` 时发 `{"notes": "..."}`，若被 400 拒绝会自动回退为 `{}` 并提示。

---

## 6. CI 集成（GitHub Actions）

已提供 `.github/workflows/publish-edge.yml`，需要配置仓库 Secrets：

| Secret | 值 |
| --- | --- |
| `EDGE_CLIENT_ID` | Publish API 的 Client ID |
| `EDGE_API_KEY` | Publish API 的 API Key |
| `EDGE_PRODUCT_ID` | 扩展 Product ID |

工作流仅手动触发（`workflow_dispatch`），可选 `bump`、`notes`、`dry_run` 输入；产物 zip 会作为 artifact 上传便于留档。pnpm 版本由 `package.json` 的 `packageManager` 字段决定，工作流无需再固定。

```yaml
- run: node scripts/publish-edge.mjs --yes --bump patch
  env:
    EDGE_CLIENT_ID: ${{ secrets.EDGE_CLIENT_ID }}
    EDGE_API_KEY: ${{ secrets.EDGE_API_KEY }}
    EDGE_PRODUCT_ID: ${{ secrets.EDGE_PRODUCT_ID }}
```

注意：CI 里 `--bump` 只改工作区内的 `package.json`，不会回写仓库。若希望版本号入库，可在工作流中追加 commit/tag 步骤，或改为本地 `pnpm publish:edge --bump patch` 后推送。

---

## 7. 安全清单

- `.env.edge` 已在 `.gitignore` 中，示例文件只保留空值；
- 日志不会打印 API Key，只显示 Product ID 前 8 位；
- API Key 泄露时立即在 Publish API 页轮换（可同时存在多个 Key，便于平滑替换）；
- 提交审核不可撤销（会进入商店审核队列），本地执行默认需要交互确认。

---

## 8. 后续可扩展

- **Chrome Web Store**：需 OAuth2 + `chromewebstore.googleapis.com`，可复用 `scripts/lib/zip.mjs` 与版本校验逻辑；
- **Firefox AMO**：`web-ext sign` 或 AMO JWT API，同样可复用打包模块；
- 若未来需要「发布后自动更新列表语言/截图」，仍需 Partner Center 手动操作，API 不提供该能力。
