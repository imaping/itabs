import type { ItabBackupEnvelope } from '@shared/schema'

export type SyncProviderId = 'webdav'

export type SyncRuntimeStatus = 'local-only' | 'ready' | 'syncing' | 'synced' | 'error'

export type SyncErrorCode = 'RESERVED' | 'INVALID_CONFIG' | 'AUTH_FAILED' | 'NETWORK_ERROR' | 'NOT_FOUND'

export interface SyncOperationResult<T = void> {
  ok: boolean
  code?: SyncErrorCode
  message: string
  data?: T
  syncedAt?: number
  remoteFileExists?: boolean
}

/**
 * 外部同步适配器统一契约（BYOS：自带存储，不占用 Cloudflare 存储配额）。
 */
export interface SyncAdapter<TConfig = unknown> {
  readonly id: SyncProviderId
  readonly label: string
  readonly isReady: boolean
  loadConfig(): TConfig
  saveConfig(config: TConfig): void
  validateConfig(config: TConfig): string | null
  testConnection(config: TConfig): Promise<SyncOperationResult>
  push(config: TConfig, envelope: ItabBackupEnvelope): Promise<SyncOperationResult>
  pull(config: TConfig): Promise<SyncOperationResult<ItabBackupEnvelope>>
}
