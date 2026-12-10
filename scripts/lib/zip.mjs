/**
 * 零依赖 ZIP 写入器（仅用于扩展商店打包）。
 *
 * - 使用 STORE（不压缩）方法，避免依赖 zlib 压缩链路带来的兼容风险；
 * - 文件名统一使用 `/`，并置 UTF-8 标志位，兼容任意解压工具与商店校验；
 * - 条目按路径排序，输出可复现（同样输入得到同样内容，时间戳除外）。
 */

import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[i] = c >>> 0
}

/** 标准 CRC-32（IEEE 802.3），ZIP 必需 */
export function crc32(buffer) {
  let c = 0xffffffff
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const ZIP_UTF8_FLAG = 0x0800
const ZIP_VERSION = 20
const LOCAL_HEADER_SIG = 0x04034b50
const CENTRAL_HEADER_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50

const DEFAULT_EXCLUDED_DIRS = new Set(['node_modules', '.git', '.github', '.vscode', '.idea'])
const DEFAULT_EXCLUDED_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini'])
const DEFAULT_EXCLUDED_EXT = /\.(zip|crx|xpi|pem|key|map|log)$/i

function toDosDateTime(date) {
  const d = date instanceof Date ? date : new Date()
  const year = Math.min(Math.max(d.getFullYear(), 1980), 2107)
  return {
    dosTime: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    dosDate: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

/**
 * 递归收集目录下的文件（跳过符号链接与常见垃圾文件）。
 * @returns {{ name: string, absPath: string, size: number }[]}
 */
export function collectFiles(rootDir, options = {}) {
  const excludeDirs = options.excludeDirs ?? DEFAULT_EXCLUDED_DIRS
  const excludeFiles = options.excludeFiles ?? DEFAULT_EXCLUDED_FILES
  const excludeExt = options.excludeExt ?? DEFAULT_EXCLUDED_EXT

  const files = []
  const walk = (dir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )
    for (const entry of entries) {
      const absPath = join(dir, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        if (excludeDirs.has(entry.name)) continue
        walk(absPath)
        continue
      }
      if (!entry.isFile()) continue
      if (excludeFiles.has(entry.name) || excludeExt.test(entry.name)) continue
      files.push({
        name: relative(rootDir, absPath).split(sep).join('/'),
        absPath,
        size: statSync(absPath).size,
      })
    }
  }
  walk(rootDir)
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return files
}

/**
 * 生成 ZIP Buffer。
 * @param {{ name: string, data: Buffer }[]} entries
 */
export function createZip(entries, options = {}) {
  if (entries.length === 0) throw new Error('zip 条目为空，请检查打包目录')
  const { dosTime, dosDate } = toDosDateTime(options.mtime ?? new Date())

  const localParts = []
  const centralParts = []
  let offset = 0

  for (const { name, data } of entries) {
    if (!name || name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')) {
      throw new Error(`非法的 zip 条目路径：${name}`)
    }
    const nameBuf = Buffer.from(name, 'utf8')
    const crc = crc32(data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(LOCAL_HEADER_SIG, 0)
    local.writeUInt16LE(ZIP_VERSION, 4)
    local.writeUInt16LE(ZIP_UTF8_FLAG, 6)
    local.writeUInt16LE(0, 8) // STORE
    local.writeUInt16LE(dosTime, 10)
    local.writeUInt16LE(dosDate, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBuf, data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(CENTRAL_HEADER_SIG, 0)
    central.writeUInt16LE(ZIP_VERSION, 4) // version made by (MS-DOS)
    central.writeUInt16LE(ZIP_VERSION, 6) // version needed
    central.writeUInt16LE(ZIP_UTF8_FLAG, 8)
    central.writeUInt16LE(0, 10) // STORE
    central.writeUInt16LE(dosTime, 12)
    central.writeUInt16LE(dosDate, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30) // extra length
    central.writeUInt16LE(0, 32) // comment length
    central.writeUInt16LE(0, 34) // disk number start
    central.writeUInt16LE(0, 36) // internal attributes
    central.writeUInt32LE(0, 38) // external attributes
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuf)

    offset += local.length + nameBuf.length + data.length
  }

  const centralBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4) // disk number
  eocd.writeUInt16LE(0, 6) // disk with central directory
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20) // comment length

  return Buffer.concat([...localParts, centralBuf, eocd])
}

/**
 * 把目录打包成 zip 文件。
 * @returns {{ path: string, bytes: number, entries: number, files: string[] }}
 */
export function zipDirectory(rootDir, outPath, options = {}) {
  const files = collectFiles(rootDir, options)
  const entries = files.map((file) => ({
    name: file.name,
    data: readFileSync(file.absPath),
  }))
  const zip = createZip(entries, { mtime: options.mtime })
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, zip)
  return { path: outPath, bytes: zip.length, entries: entries.length, files: files.map((f) => f.name) }
}
