import { Hono } from 'hono'
import { z } from 'zod'
import type { AuthStatusResponse } from '@shared/schema'
import {
  clearSessionCookie,
  issueSessionCookie,
  timingSafeEqualText,
} from '../middleware/auth'
import { getAccessMode, type AppEnv } from '../types'

const LoginBodySchema = z.object({
  password: z.string().min(1).max(256),
})

export const authRoutes = new Hono<AppEnv>()

authRoutes.get('/status', (c) => {
  const payload: AuthStatusResponse = {
    accessMode: getAccessMode(c.env),
    authenticated: c.get('isAuthenticated'),
    passwordConfigured: Boolean(c.env.ADMIN_PASSWORD?.trim()),
  }
  return c.json(payload)
})

authRoutes.post('/login', async (c) => {
  const configuredPassword = c.env.ADMIN_PASSWORD?.trim()
  if (!configuredPassword) {
    return c.json(
      {
        error: '服务端尚未配置 ADMIN_PASSWORD 密钥，请先在 .dev.vars 或 Cloudflare Secret 中配置',
      },
      503,
    )
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: '请求体格式错误' }, 400)
  }

  const parsed = LoginBodySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: '请输入管理密码' }, 400)
  }

  const matched = await timingSafeEqualText(parsed.data.password, configuredPassword)
  if (!matched) {
    return c.json({ error: '密码错误' }, 401)
  }

  await issueSessionCookie(c)
  return c.json({ ok: true })
})

authRoutes.post('/logout', (c) => {
  clearSessionCookie(c)
  return c.json({ ok: true })
})
