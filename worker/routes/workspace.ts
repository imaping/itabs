import { Hono } from 'hono'
import { z } from 'zod'
import { createDefaultWorkspace } from '@shared/presets'
import {
  SyncPushRequestSchema,
  WorkspacePayloadSchema,
  type BackupSummary,
  type WorkspaceResponse,
} from '@shared/schema'
import { requireAuth, requireReadAccess } from '../middleware/auth'
import type { AppEnv } from '../types'

interface WorkspaceRow {
  id: string
  revision: number
  payload_json: string
  updated_at: number
}

interface BackupRow {
  id: string
  label: string
  revision: number
  payload_json: string
  created_at: number
}

const MAX_BACKUPS = 30
const AUTO_BACKUP_INTERVAL_MS = 10 * 60 * 1000 // 10 分钟自动留一份历史快照

async function pruneOldBackups(db: D1Database): Promise<void> {
  await db
    .prepare(
      `DELETE FROM workspace_backups
       WHERE id NOT IN (
         SELECT id FROM workspace_backups ORDER BY created_at DESC LIMIT ?
       )`,
    )
    .bind(MAX_BACKUPS)
    .run()
}

async function createBackupRecord(
  db: D1Database,
  label: string,
  revision: number,
  payloadJson: string,
): Promise<BackupSummary> {
  const id = crypto.randomUUID()
  const now = Date.now()
  await db
    .prepare(
      `INSERT INTO workspace_backups (id, label, revision, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, label, revision, payloadJson, now)
    .run()

  await pruneOldBackups(db)
  return { id, label, revision, createdAt: now }
}

export const workspaceRoutes = new Hono<AppEnv>()

workspaceRoutes.get('/', requireReadAccess, async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT id, revision, payload_json, updated_at FROM workspace_state WHERE id = 'default'`,
  ).first<WorkspaceRow>()

  if (!row) {
    const fallback: WorkspaceResponse = {
      revision: 0,
      updatedAt: Date.now(),
      payload: createDefaultWorkspace(),
    }
    return c.json(fallback)
  }

  try {
    const parsed = WorkspacePayloadSchema.parse(JSON.parse(row.payload_json))
    const res: WorkspaceResponse = {
      revision: row.revision,
      updatedAt: row.updated_at,
      payload: parsed,
    }
    return c.json(res)
  } catch {
    const fallback: WorkspaceResponse = {
      revision: row.revision,
      updatedAt: row.updated_at,
      payload: createDefaultWorkspace(),
    }
    return c.json(fallback)
  }
})

workspaceRoutes.put('/', requireAuth, async (c) => {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    return c.json({ error: '无效的 JSON 请求体' }, 400)
  }

  const parsed = SyncPushRequestSchema.safeParse(raw)
  if (!parsed.success) {
    return c.json({ error: '工作区数据校验失败', details: parsed.error.flatten() }, 400)
  }

  const { baseRevision, force, backupLabel, payload } = parsed.data
  const now = Date.now()
  const payloadJson = JSON.stringify(payload)

  const existing = await c.env.DB.prepare(
    `SELECT revision, payload_json, updated_at FROM workspace_state WHERE id = 'default'`,
  ).first<WorkspaceRow>()

  if (!existing) {
    const nextRevision = 1
    await c.env.DB.prepare(
      `INSERT INTO workspace_state (id, revision, payload_json, updated_at)
       VALUES ('default', ?, ?, ?)`,
    )
      .bind(nextRevision, payloadJson, now)
      .run()

    await createBackupRecord(c.env.DB, backupLabel || '首次初始化快照', nextRevision, payloadJson)
    return c.json({ revision: nextRevision, updatedAt: now })
  }

  if (!force && existing.revision !== baseRevision) {
    return c.json(
      {
        error: '检测到其他设备已有较新更改，请先拉取最新云端数据或选择覆盖',
        conflict: true,
        serverRevision: existing.revision,
        serverUpdatedAt: existing.updated_at,
      },
      409,
    )
  }

  const nextRevision = existing.revision + 1
  await c.env.DB.prepare(
    `UPDATE workspace_state
     SET revision = ?, payload_json = ?, updated_at = ?
     WHERE id = 'default'`,
  )
    .bind(nextRevision, payloadJson, now)
    .run()

  if (backupLabel) {
    await createBackupRecord(c.env.DB, backupLabel, nextRevision, payloadJson)
  } else {
    const lastBackup = await c.env.DB.prepare(
      `SELECT created_at FROM workspace_backups ORDER BY created_at DESC LIMIT 1`,
    ).first<{ created_at: number }>()

    if (!lastBackup || now - lastBackup.created_at >= AUTO_BACKUP_INTERVAL_MS) {
      await createBackupRecord(c.env.DB, '自动快照', nextRevision, payloadJson)
    }
  }

  return c.json({ revision: nextRevision, updatedAt: now })
})

workspaceRoutes.get('/backups', requireAuth, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, label, revision, created_at
     FROM workspace_backups
     ORDER BY created_at DESC
     LIMIT ?`,
  )
    .bind(MAX_BACKUPS)
    .all<Omit<BackupRow, 'payload_json'>>()

  const list: BackupSummary[] = results.map((r) => ({
    id: r.id,
    label: r.label,
    revision: r.revision,
    createdAt: r.created_at,
  }))
  return c.json({ backups: list })
})

workspaceRoutes.post('/backups', requireAuth, async (c) => {
  const bodySchema = z.object({
    label: z.string().trim().min(1).max(60).default('手动备份'),
  })

  let label = '手动备份'
  try {
    const json = await c.req.json()
    const parsed = bodySchema.safeParse(json)
    if (parsed.success) label = parsed.data.label
  } catch {
    // 允许空请求体
  }

  const existing = await c.env.DB.prepare(
    `SELECT revision, payload_json FROM workspace_state WHERE id = 'default'`,
  ).first<WorkspaceRow>()

  if (!existing) {
    return c.json({ error: '当前云端尚无已保存的数据' }, 404)
  }

  const created = await createBackupRecord(c.env.DB, label, existing.revision, existing.payload_json)
  return c.json({ backup: created })
})

workspaceRoutes.post('/backups/:id/restore', requireAuth, async (c) => {
  const id = c.req.param('id')
  const target = await c.env.DB.prepare(
    `SELECT id, label, revision, payload_json, created_at
     FROM workspace_backups
     WHERE id = ?`,
  )
    .bind(id)
    .first<BackupRow>()

  if (!target) {
    return c.json({ error: '未找到指定历史快照' }, 404)
  }

  const current = await c.env.DB.prepare(
    `SELECT revision, payload_json FROM workspace_state WHERE id = 'default'`,
  ).first<WorkspaceRow>()

  const now = Date.now()
  if (current) {
    await createBackupRecord(c.env.DB, '恢复前自动保护快照', current.revision, current.payload_json)
  }

  const nextRevision = (current?.revision ?? 0) + 1
  if (current) {
    await c.env.DB.prepare(
      `UPDATE workspace_state SET revision = ?, payload_json = ?, updated_at = ? WHERE id = 'default'`,
    )
      .bind(nextRevision, target.payload_json, now)
      .run()
  } else {
    await c.env.DB.prepare(
      `INSERT INTO workspace_state (id, revision, payload_json, updated_at) VALUES ('default', ?, ?, ?)`,
    )
      .bind(nextRevision, target.payload_json, now)
      .run()
  }

  const payload = WorkspacePayloadSchema.parse(JSON.parse(target.payload_json))
  const res: WorkspaceResponse = {
    revision: nextRevision,
    updatedAt: now,
    payload,
  }
  return c.json(res)
})

workspaceRoutes.delete('/backups/:id', requireAuth, async (c) => {
  const id = c.req.param('id')
  await c.env.DB.prepare(`DELETE FROM workspace_backups WHERE id = ?`).bind(id).run()
  return c.json({ ok: true })
})
