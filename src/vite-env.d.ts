/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TARGET?: 'web' | 'extension'
  readonly VITE_EXT_BROWSER?: 'chrome' | 'firefox'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
