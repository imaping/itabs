import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { buildExtensionManifest, type ExtensionBrowserTarget } from './extension/manifest'

const __dirname = dirname(fileURLToPath(import.meta.url))

function readPackageVersion(): string {
  try {
    const pkgRaw = readFileSync(resolve(__dirname, 'package.json'), 'utf-8')
    const pkg = JSON.parse(pkgRaw) as { version?: string }
    return pkg.version || '1.0.0'
  } catch {
    return '1.0.0'
  }
}

function itabsExtensionBundlePlugin(target: ExtensionBrowserTarget, outDir: string): Plugin {
  return {
    name: 'itabs-extension-bundle',
    transformIndexHtml(html) {
      return html
        .replace(/<link\s+rel=["']manifest["'][^>]*>\s*/gi, '')
        .replace(/href=["']\/icon\.svg["']/gi, 'href="./icon.svg"')
    },
    closeBundle() {
      const iconsOutDir = resolve(outDir, 'icons')
      mkdirSync(iconsOutDir, { recursive: true })

      const manifest = buildExtensionManifest(target, readPackageVersion())
      writeFileSync(resolve(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8')

      for (const size of ['16', '32', '48', '128']) {
        const src = resolve(__dirname, 'extension', 'icons', `icon-${size}.png`)
        if (existsSync(src)) {
          copyFileSync(src, resolve(iconsOutDir, `icon-${size}.png`))
        }
      }

      const svgSrc = resolve(__dirname, 'public', 'icon.svg')
      if (existsSync(svgSrc)) {
        copyFileSync(svgSrc, resolve(outDir, 'icon.svg'))
      }

      // 复制 i18n 语言清单（商店据此识别扩展支持的语言，manifest 通过 __MSG_*__ 引用）
      const localesSrc = resolve(__dirname, 'extension', '_locales')
      if (existsSync(localesSrc)) {
        cpSync(localesSrc, resolve(outDir, '_locales'), { recursive: true })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const target: ExtensionBrowserTarget = mode === 'firefox' ? 'firefox' : 'chrome'
  const outDir = resolve(__dirname, 'dist-extension', target)

  return {
    base: './',
    publicDir: false,
    define: {
      'import.meta.env.VITE_TARGET': JSON.stringify('extension'),
      'import.meta.env.VITE_EXT_BROWSER': JSON.stringify(target),
    },
    plugins: [
      vue(),
      tailwindcss(),
      itabsExtensionBundlePlugin(target, outDir),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
      },
    },
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'index.html'),
          popup: resolve(__dirname, 'popup.html'),
          background: resolve(__dirname, 'src/extension/background.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) => {
            if (chunkInfo.name === 'background') return 'background.js'
            return 'assets/[name]-[hash].js'
          },
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  }
})
