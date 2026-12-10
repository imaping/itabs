#!/usr/bin/env node
/**
 * 通过 Microsoft Edge Add-ons Update REST API（v1.1，API Key 认证）发布扩展。
 *
 * 流程：构建 → 校验产物 → 打包 zip → 上传到 draft submission → 轮询校验结果 → 提交审核 → 轮询发布结果
 *
 * 官方文档：
 * - 使用 API：https://learn.microsoft.com/microsoft-edge/extensions/update/api/using-addons-api?tabs=v1-1
 * - 接口参考：https://learn.microsoft.com/microsoft-edge/extensions/update/api/addons-api-reference?tabs=v1-1
 *
 * 常用命令：
 *   pnpm publish:edge            # 全流程（交互确认后提交审核）
 *   pnpm publish:edge --dry-run  # 只构建 + 校验 + 打包，不发请求
 *   pnpm publish:edge --no-publish --yes  # 上传并等待校验通过，不提交审核
 *   pnpm publish:edge --yes --bump patch  # CI：提版本 + 发布
 */

import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipDirectory } from './lib/zip.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EXT_DIR = join(ROOT, 'dist-extension', 'chrome')
const PACKAGE_JSON = join(ROOT, 'package.json')
const API_BASE = 'https://api.addons.microsoftedge.microsoft.com'
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000
const DEFAULT_INTERVAL_MS = 5000

const HTTP_HINTS = {
  400: '请求体或包内容不被接受',
  401: 'Client ID / API Key 无效、已过期或被吊销',
  403: '账号未启用 Publish API，或没有该产品的权限',
  404: 'Product ID 不正确（应为 128 位 GUID）',
  409: '已有提交处于冲突状态',
  413: '包体积超出商店上限',
  429: '请求过于频繁，请稍后重试',
  500: 'Edge 服务端错误，可稍后重试',
  503: 'Edge 服务暂时不可用，可稍后重试',
}

const ANSI = {
  reset: '\u001b[0m',
  dim: '\u001b[2m',
  bold: '\u001b[1m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  red: '\u001b[31m',
  cyan: '\u001b[36m',
}

const useColor = process.stdout.isTTY && !process.env.NO_COLOR
function paint(text, color) {
  return useColor ? `${color}${text}${ANSI.reset}` : text
}

const log = (message) => console.log(`${paint('[edge]', ANSI.cyan)} ${message}`)
const step = (message) => console.log(`\n${paint('▶', ANSI.cyan)} ${paint(message, ANSI.bold)}`)
const warn = (message) => console.warn(`${paint('[warn]', ANSI.yellow)} ${message}`)
const success = (message) => console.log(`${paint('✓', ANSI.green)} ${message}`)

function fatal(message) {
  const error = new Error(message)
  error.isPublishError = true
  throw error
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

// ---------------------------------------------------------------------------
// 参数与环境变量
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`
通过 Edge Add-ons Update REST API（v1.1）发布扩展

用法：
  pnpm publish:edge [选项]

选项：
  --dry-run            只构建、校验、打包，不发起任何网络请求
  --skip-build         跳过构建，直接使用 dist-extension/chrome
  --no-publish         上传并等待校验通过后停止，不提交审核（默认会提交审核）
  --publish            显式提交审核（默认行为）
  --yes, -y            跳过交互确认（CI 必填）
  --bump <kind>        构建前提升版本号：patch | minor | major
  --notes <text>       审核备注（也可用 EDGE_CERT_NOTES）
  --product-id <id>    覆盖 EDGE_PRODUCT_ID
  --zip <path>         自定义 zip 输出路径
  --timeout <秒>       单次轮询超时，默认 600
  --interval <秒>      轮询间隔，默认 5
  --help, -h           显示帮助

环境变量（可写入仓库根目录 .env.edge）：
  EDGE_CLIENT_ID       Partner Center → Publish API 生成的 Client ID
  EDGE_API_KEY         Partner Center → Publish API 生成的 API Key
  EDGE_PRODUCT_ID      扩展的 Product ID（128 位 GUID）
  EDGE_CERT_NOTES      可选，审核备注
`)
}

function parseArgs(argv) {
  const options = {
    help: false,
    dryRun: false,
    skipBuild: false,
    publish: true,
    yes: false,
    bump: '',
    notes: '',
    productId: '',
    zipPath: '',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    intervalMs: DEFAULT_INTERVAL_MS,
  }

  const failArg = (message) => fatal(`${message}\n使用 --help 查看可用选项`)

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i]
    if (raw === '-y') {
      options.yes = true
      continue
    }
    if (raw === '-h') {
      options.help = true
      continue
    }
    if (!raw.startsWith('--')) failArg(`无法识别的参数：${raw}`)
    const body = raw.slice(2)
    const separatorIndex = body.indexOf('=')
    const key = separatorIndex === -1 ? body : body.slice(0, separatorIndex)
    const inlineValue = separatorIndex === -1 ? undefined : body.slice(separatorIndex + 1)
    const nextValue = () => {
      if (inlineValue !== undefined) return inlineValue
      const value = argv[++i]
      if (value === undefined) failArg(`参数 --${key} 缺少取值`)
      return value
    }

    switch (key) {
      case 'help':
      case 'h':
        options.help = true
        break
      case 'dry-run':
        options.dryRun = true
        options.publish = false
        break
      case 'skip-build':
        options.skipBuild = true
        break
      case 'publish':
        options.publish = true
        break
      case 'no-publish':
        options.publish = false
        break
      case 'yes':
      case 'y':
        options.yes = true
        break
      case 'bump': {
        const kind = nextValue()
        if (!['patch', 'minor', 'major'].includes(kind)) failArg(`--bump 只支持 patch / minor / major，收到 ${kind}`)
        options.bump = kind
        break
      }
      case 'notes':
        options.notes = nextValue()
        break
      case 'product-id':
        options.productId = nextValue()
        break
      case 'zip':
        options.zipPath = nextValue()
        break
      case 'timeout':
        options.timeoutMs = parsePositiveInt(nextValue(), '--timeout') * 1000
        break
      case 'interval':
        options.intervalMs = parsePositiveInt(nextValue(), '--interval') * 1000
        break
      default:
        failArg(`未知选项：--${key}`)
    }
  }

  return options
}

function parsePositiveInt(value, label) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) fatal(`${label} 需要正整数秒，收到 ${value}`)
  return Math.floor(parsed)
}

function loadEnvFile(path) {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (!match) continue
    const key = match[1]
    let value = match[2].trim()
    if (/^(["']).*\1$/.test(value)) {
      value = value.slice(1, -1)
    } else {
      value = value.replace(/\s+#.*$/, '').trim()
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function loadEnv() {
  loadEnvFile(join(ROOT, '.env.edge'))
  loadEnvFile(join(ROOT, '.env'))
}

// ---------------------------------------------------------------------------
// 版本号与构建
// ---------------------------------------------------------------------------

function readPackage() {
  return JSON.parse(readFileSync(PACKAGE_JSON, 'utf8'))
}

function writePackage(pkg) {
  writeFileSync(PACKAGE_JSON, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')
}

function bumpVersion(version, kind) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version)
  if (!match) fatal(`package.json 版本号 ${version} 不是合法的 semver，无法自动提升`)
  let major = Number(match[1])
  let minor = Number(match[2])
  let patch = Number(match[3])
  if (kind === 'major') {
    major += 1
    minor = 0
    patch = 0
  } else if (kind === 'minor') {
    minor += 1
    patch = 0
  } else {
    patch += 1
  }
  return `${major}.${minor}.${patch}`
}

function runBuild() {
  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) fatal('找不到 vite，请先执行 pnpm install')

  step('构建扩展（vite build --config vite.config.extension.ts --mode chrome）')
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--config', 'vite.config.extension.ts', '--mode', 'chrome'],
    { cwd: ROOT, stdio: 'inherit' },
  )
  if (result.error) fatal(`调用构建失败：${result.error.message}`)
  if (result.status !== 0) fatal(`构建失败（退出码 ${result.status ?? '未知'}）`)
  success('构建完成')
}

// ---------------------------------------------------------------------------
// 产物校验
// ---------------------------------------------------------------------------

function referencedFiles(manifest) {
  const files = new Set()
  const add = (value) => {
    if (typeof value === 'string' && value) files.add(value)
  }
  Object.values(manifest.icons ?? {}).forEach(add)
  Object.values(manifest.action?.default_icon ?? {}).forEach(add)
  add(manifest.action?.default_popup)
  Object.values(manifest.chrome_url_overrides ?? {}).forEach(add)
  add(manifest.background?.service_worker)
  for (const script of manifest.background?.scripts ?? []) add(script)
  return [...files]
}

function validateExtension(expectedVersion) {
  const errors = []
  const warnings = []
  const locales = []
  const placeholders = new Set()

  const manifestPath = join(EXT_DIR, 'manifest.json')
  if (!existsSync(manifestPath)) {
    return {
      errors: [`缺少 ${manifestPath}，请先执行 pnpm build:ext（或去掉 --skip-build）`],
      warnings,
      locales,
      placeholders,
      manifest: null,
    }
  }

  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    return {
      errors: [`manifest.json 解析失败：${error.message}`],
      warnings,
      locales,
      placeholders,
      manifest: null,
    }
  }

  if (manifest.manifest_version !== 3) errors.push(`manifest_version 应为 3，实际 ${manifest.manifest_version}`)

  if (expectedVersion && manifest.version !== expectedVersion) {
    errors.push(
      `产物版本 ${manifest.version} 与 package.json 版本 ${expectedVersion} 不一致，请重新构建（或去掉 --skip-build）`,
    )
  }

  for (const match of JSON.stringify(manifest).matchAll(/__MSG_([A-Za-z0-9_@]+)__/g)) {
    placeholders.add(match[1])
  }

  if (placeholders.size > 0) {
    if (!manifest.default_locale) {
      errors.push('manifest 使用了 __MSG_ 占位符，但缺少 default_locale；Chrome / Edge 会拒绝加载')
    } else {
      const localesDir = join(EXT_DIR, '_locales')
      if (!existsSync(localesDir)) {
        errors.push('缺少 _locales 目录，商店不会识别多语言，认证也可能失败')
      } else {
        const dirs = readdirSync(localesDir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
        locales.push(...dirs)

        if (!dirs.includes(manifest.default_locale)) {
          errors.push(`_locales 中缺少 default_locale 对应目录：_locales/${manifest.default_locale}`)
        }

        for (const locale of dirs) {
          const messagesPath = join(localesDir, locale, 'messages.json')
          const isDefault = locale === manifest.default_locale
          if (!existsSync(messagesPath)) {
            ;(isDefault ? errors : warnings).push(`_locales/${locale}/messages.json 不存在`)
            continue
          }
          let messages
          try {
            messages = JSON.parse(readFileSync(messagesPath, 'utf8'))
          } catch (error) {
            errors.push(`_locales/${locale}/messages.json 解析失败：${error.message}`)
            continue
          }
          for (const key of placeholders) {
            if (!messages[key]?.message) {
              ;(isDefault ? errors : warnings).push(
                `_locales/${locale} 缺少占位符 ${key}（manifest 引用了 __MSG_${key}__）`,
              )
            }
          }
        }
      }
    }
  }

  for (const file of referencedFiles(manifest)) {
    if (!existsSync(join(EXT_DIR, file))) errors.push(`manifest 引用的文件不存在：${file}`)
  }

  if (!manifest.chrome_url_overrides?.newtab) {
    warnings.push('manifest 未接管新标签页（chrome_url_overrides.newtab）')
  }

  return { errors, warnings, locales, placeholders, manifest }
}

function printValidation(result) {
  const { errors, warnings, locales, placeholders, manifest } = result

  if (warnings.length > 0) {
    for (const message of warnings) warn(message)
  }

  if (errors.length > 0) {
    for (const message of errors) console.error(`${paint('✗', ANSI.red)} ${message}`)
    fatal(`产物校验未通过（${errors.length} 个问题）`)
  }

  const parts = [
    `版本 ${manifest.version}`,
    `MV${manifest.manifest_version}`,
    `permissions: ${(manifest.permissions ?? []).join(', ') || '无'}`,
    `host_permissions: ${(manifest.host_permissions ?? []).join(', ') || '无'}`,
  ]
  if (locales.length > 0) {
    parts.push(`语言: ${locales.join(', ')}（default=${manifest.default_locale}）`)
  }
  if (placeholders.size > 0) parts.push(`i18n 占位符: ${[...placeholders].join(', ')}`)
  success(`产物校验通过 · ${parts.join(' · ')}`)
}

// ---------------------------------------------------------------------------
// 打包
// ---------------------------------------------------------------------------

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function packExtension(version, customPath) {
  step('打包扩展（STORE 方法，无外部依赖）')
  const outputPath = customPath
    ? resolve(ROOT, customPath)
    : join(ROOT, 'dist-extension', `itabs-edge-v${version}.zip`)
  let result
  try {
    result = zipDirectory(EXT_DIR, outputPath)
  } catch (error) {
    fatal(`打包失败：${error.message}`)
  }
  const checksum = sha256File(result.path)
  success(
    `${result.path.replace(/\\/g, '/').replace(`${ROOT.replace(/\\/g, '/')}/`, '')} · ${formatBytes(result.bytes)} · ${result.entries} 个文件 · sha256 ${checksum.slice(0, 16)}…`,
  )
  return { ...result, sha256: checksum }
}

// ---------------------------------------------------------------------------
// Edge Add-ons API（v1.1）
// ---------------------------------------------------------------------------

function authHeaders(auth, extra = {}) {
  return {
    Authorization: `ApiKey ${auth.apiKey}`,
    'X-ClientID': auth.clientId,
    ...extra,
  }
}

async function apiRequest({ method, path, auth, body, headers, timeoutMs = 120_000 }) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: authHeaders(auth, headers),
    body,
    signal: AbortSignal.timeout(timeoutMs),
  })
  const text = await response.text()
  return { response, text }
}

function describeHttpError(status, text) {
  const hint = HTTP_HINTS[status]
  const detail = (text || '').trim().slice(0, 800)
  return `HTTP ${status}${hint ? `（${hint}）` : ''}${detail ? `\n${detail}` : ''}`
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function extractOperationId(location) {
  if (!location) return ''
  const raw = String(location).trim()
  if (!/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '')
  try {
    const segments = new URL(raw).pathname.split('/').filter(Boolean)
    return decodeURIComponent(segments[segments.length - 1] ?? '')
  } catch {
    return raw
  }
}

async function apiGet(path, auth) {
  for (let attempt = 1; ; attempt++) {
    let result
    try {
      result = await apiRequest({ method: 'GET', path, auth })
    } catch (error) {
      if (attempt >= 3) fatal(`请求 ${path} 失败：${error.message}`)
      warn(`网络异常，${attempt * 2}s 后重试：${error.message}`)
      await sleep(attempt * 2000)
      continue
    }
    if (result.response.status === 429 && attempt < 4) {
      const retryAfter = Number(result.response.headers.get('retry-after')) || 5
      warn(`被限流，${retryAfter}s 后重试`)
      await sleep(retryAfter * 1000)
      continue
    }
    return result
  }
}

async function uploadPackage({ auth, productId, zipPath, zipBuffer }) {
  const body = zipBuffer ?? readFileSync(zipPath)
  let lastError = null

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { response, text } = await apiRequest({
        method: 'POST',
        path: `/v1/products/${productId}/submissions/draft/package`,
        auth,
        body,
        headers: { 'Content-Type': 'application/zip' },
        timeoutMs: 300_000,
      })
      if (response.status !== 202 && response.status !== 200) {
        fatal(`上传失败：${describeHttpError(response.status, text)}`)
      }
      const operationId = extractOperationId(response.headers.get('location'))
      if (!operationId) {
        fatal(`上传已受理，但响应缺少 Location header，无法获取 operationId：\n${text.slice(0, 500)}`)
      }
      return operationId
    } catch (error) {
      if (error.isPublishError) throw error
      lastError = error
      if (attempt < 3) {
        warn(`上传网络异常（第 ${attempt} 次），${attempt * 3}s 后重试：${error.message}`)
        await sleep(attempt * 3000)
      }
    }
  }
  fatal(`上传失败：${lastError?.message ?? '未知网络错误'}`)
}

async function pollOperation({ label, path, auth, timeoutMs, intervalMs }) {
  const startedAt = Date.now()

  for (;;) {
    const { response, text } = await apiGet(path(), auth)
    if (!response.ok) fatal(`${label}状态查询失败：${describeHttpError(response.status, text)}`)

    const body = parseJson(text)
    if (!body || typeof body.status !== 'string') {
      fatal(`${label}返回了无法识别的响应：\n${text.slice(0, 800)}`)
    }

    if (body.status === 'Succeeded') {
      success(`${label}成功${body.message ? `：${body.message}` : ''}`)
      return body
    }

    if (body.status === 'Failed') {
      const details = body.errors ? `\n${JSON.stringify(body.errors, null, 2)}` : ''
      fatal(
        `${label}失败：${body.message || '商店未返回原因'}${body.errorCode ? `（${body.errorCode}）` : ''}${details}`,
      )
    }

    const elapsedMs = Date.now() - startedAt
    if (elapsedMs + intervalMs > timeoutMs) {
      fatal(`${label}等待超时（${Math.round(timeoutMs / 1000)}s），最后状态：${body.status}`)
    }
    log(`${label}进行中… ${Math.round(elapsedMs / 1000)}s（status=${body.status}）`)
    await sleep(intervalMs)
  }
}

async function publishSubmission({ auth, productId, notes }) {
  const url = `/v1/products/${productId}/submissions`
  const headers = { 'Content-Type': 'application/json; charset=utf-8' }

  let result = await apiRequest({
    method: 'POST',
    path: url,
    auth,
    headers,
    body: JSON.stringify(notes ? { notes } : {}),
  })

  // 官方文档对备注格式描述不一致（JSON / 纯文本），带备注被拒时回退为空备注重试一次
  if (notes && result.response.status === 400) {
    warn('带审核备注提交被拒绝（400），改为空备注重试；备注可稍后在 Partner Center 补充')
    result = await apiRequest({ method: 'POST', path: url, auth, headers, body: '{}' })
  }

  if (result.response.status !== 202 && result.response.status !== 200) {
    fatal(`提交审核失败：${describeHttpError(result.response.status, result.text)}`)
  }

  const operationId = extractOperationId(result.response.headers.get('location'))
  if (!operationId) {
    fatal(`提交已受理，但响应缺少 Location header，无法获取 operationId：\n${result.text.slice(0, 500)}`)
  }
  return operationId
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

function printSetupHelp(missing) {
  console.error(`
${paint('缺少必需配置：', ANSI.red)}${missing.join('、')}

一次性配置步骤：
  1. 打开 Partner Center（Microsoft Edge 计划）：
     https://partner.microsoft.com/dashboard/microsoftedge/public/login
  2. 左侧「Microsoft Edge」→「Publish API」→ 启用新体验（Enable）→「Create API credentials」
  3. 复制 Client ID 与 API Key（API Key 只显示一次，务必立即保存）
  4. 在「扩展概览」页或地址栏中获取 Product ID：
     .../microsoftedge/{Product ID}/packages
  5. 在仓库根目录创建 .env.edge（参考 .env.edge.example）：
       EDGE_CLIENT_ID=...
       EDGE_API_KEY=...
       EDGE_PRODUCT_ID=...

注意：v1（Bearer Token）接口已于 2024-12-31 停止支持，本脚本只使用 v1.1（API Key）。
`)
}

async function confirmPublish(version) {
  if (!process.stdin.isTTY) {
    fatal('非交互终端下不会自动提交审核，请显式追加 --yes')
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = (await rl.question(`即将把 v${version} 提交 Edge 审核，继续？(y/N) `))
      .trim()
      .toLowerCase()
    return answer === 'y' || answer === 'yes'
  } finally {
    rl.close()
  }
}

function printSummary({ version, productId, pack, uploadOperationId, publishOperationId, startedAt }) {
  const lines = [
    `产品：${productId}`,
    `版本：${version}`,
    `包文件：${pack.path.replace(/\\/g, '/').replace(`${ROOT.replace(/\\/g, '/')}/`, '')}`,
    `包大小：${formatBytes(pack.bytes)}（${pack.entries} 个文件）`,
    `SHA-256：${pack.sha256}`,
    `上传 operationId：${uploadOperationId}`,
  ]
  if (publishOperationId) lines.push(`发布 operationId：${publishOperationId}`)
  lines.push(`耗时：${Math.round((Date.now() - startedAt) / 1000)}s`)

  console.log(`\n${paint('完成', ANSI.bold + ANSI.green)}`)
  for (const line of lines) console.log(`  ${line}`)
  if (publishOperationId) {
    console.log(`\n${paint('审核通常需要 1–7 个工作日，可在 Partner Center 查看进度。', ANSI.dim)}`)
  } else {
    console.log(`\n${paint('包已上传并通过校验，但未提交审核；确认无误后执行 pnpm publish:edge --yes。', ANSI.dim)}`)
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    printHelp()
    return
  }

  loadEnv()
  const startedAt = Date.now()

  const productId = (options.productId || process.env.EDGE_PRODUCT_ID || '').trim()
  const clientId = (process.env.EDGE_CLIENT_ID || '').trim()
  const apiKey = (process.env.EDGE_API_KEY || '').trim()

  // 凭据缺失时提前退出，避免白跑一次构建
  if (!options.dryRun) {
    const missing = []
    if (!clientId) missing.push('EDGE_CLIENT_ID')
    if (!apiKey) missing.push('EDGE_API_KEY')
    if (!productId) missing.push('EDGE_PRODUCT_ID（或 --product-id）')
    if (missing.length > 0) {
      printSetupHelp(missing)
      process.exitCode = 2
      return
    }
  }

  const pkgBefore = readPackage()
  let version = pkgBefore.version

  if (options.bump) {
    if (options.skipBuild) fatal('--bump 需要伴随构建，请去掉 --skip-build')
    version = bumpVersion(version, options.bump)
    writePackage({ ...pkgBefore, version })
    success(`版本号已提升：${pkgBefore.version} → ${version}（记得提交 package.json）`)
  }

  if (!options.skipBuild) runBuild()

  const validation = validateExtension(version)
  printValidation(validation)
  const currentVersion = validation.manifest.version

  const pack = packExtension(currentVersion, options.zipPath)
  const zipBuffer = options.dryRun ? null : readFileSync(pack.path)

  if (options.dryRun) {
    log('dry-run：已跳过所有网络请求。检查无误后执行 pnpm publish:edge --yes')
    return
  }

  const auth = { clientId, apiKey }
  const notes = (options.notes || process.env.EDGE_CERT_NOTES || '').trim()

  step(`上传包到 Edge 加载项草稿（product ${productId.slice(0, 8)}…）`)
  const uploadOperationId = await uploadPackage({ auth, productId, zipPath: pack.path, zipBuffer })
  success(`上传已受理 · operationId ${uploadOperationId}`)

  step('等待包校验结果')
  await pollOperation({
    label: '包校验',
    auth,
    timeoutMs: options.timeoutMs,
    intervalMs: options.intervalMs,
    path: () => `/v1/products/${productId}/submissions/draft/package/operations/${uploadOperationId}`,
  })

  if (!options.publish) {
    printSummary({ version: currentVersion, productId, pack, uploadOperationId, startedAt })
    return
  }

  if (!options.yes) {
    const confirmed = await confirmPublish(currentVersion)
    if (!confirmed) {
      printSummary({ version: currentVersion, productId, pack, uploadOperationId, startedAt })
      return
    }
  }

  step('提交审核')
  const publishOperationId = await publishSubmission({ auth, productId, notes })
  success(`提交已受理 · operationId ${publishOperationId}`)

  step('等待发布结果')
  await pollOperation({
    label: '提交审核',
    auth,
    timeoutMs: options.timeoutMs,
    intervalMs: options.intervalMs,
    path: () => `/v1/products/${productId}/submissions/operations/${publishOperationId}`,
  })

  printSummary({
    version: currentVersion,
    productId,
    pack,
    uploadOperationId,
    publishOperationId,
    startedAt,
  })
}

main().catch((error) => {
  console.error(`\n${paint('✗ 发布失败', ANSI.red)} ${error.message}`)
  process.exitCode = 1
})
