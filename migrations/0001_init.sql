-- MyTab 个人网址导航 D1 初始化迁移

CREATE TABLE IF NOT EXISTS workspace_state (
  id TEXT PRIMARY KEY DEFAULT 'default',
  revision INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_backups (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  revision INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspace_backups_created_at
  ON workspace_backups (created_at DESC);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('wallpaper', 'icon')),
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_assets_kind_created
  ON media_assets (kind, created_at DESC);
