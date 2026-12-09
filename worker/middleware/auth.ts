import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { sign, verify } from 'hono/jwt'
import { getAccessMode, type AppEnv } from '../types'

const AUTH_COOKIE_NAME = 'itabs_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 天

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return new Uint8Array(digest)
}

export async function timingSafeEqualText(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)])
  let diff = 0
  for (let i = 0; i < hashA.length; i++) {
    diff |= hashA[i] ^ hashB[i]
  }
  return diff === 0
}

function getJwtSecret(c: Context<AppEnv>): string | null {
  const secret = c.env.JWT_SECRET?.trim()
  if (secret && secret.length >= 16) return secret
  const pwd = c.env.ADMIN_PASSWORD?.trim()
  if (pwd) return `itabs-derived-${pwd}`
  return null
}

export async function checkSessionAuthenticated(c: Context<AppEnv>): Promise<boolean> {
  const token = getCookie(c, AUTH_COOKIE_NAME)
  if (!token) return false

  const secret = getJwtSecret(c)
  if (!secret) return false

  try {
    const payload = await verify(token, secret, 'HS256')
    return payload.sub === 'owner'
  } catch {
    return false
  }
}

export async function issueSessionCookie(c: Context<AppEnv>): Promise<void> {
  const secret = getJwtSecret(c)
  if (!secret) {
    throw new Error('ADMIN_PASSWORD or JWT_SECRET is not configured')
  }

  const now = Math.floor(Date.now() / 1000)
  const token = await sign(
    {
      sub: 'owner',
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    },
    secret,
    'HS256',
  )

  const isHttps = new URL(c.req.url).protocol === 'https:'
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, AUTH_COOKIE_NAME, { path: '/' })
}

export const attachAuthState: MiddlewareHandler<AppEnv> = async (c, next) => {
  const isAuthenticated = await checkSessionAuthenticated(c)
  c.set('isAuthenticated', isAuthenticated)
  await next()
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('isAuthenticated')) {
    return c.json({ error: '请先输入管理密码解锁编辑权限' }, 401)
  }
  await next()
}

export const requireReadAccess: MiddlewareHandler<AppEnv> = async (c, next) => {
  const accessMode = getAccessMode(c.env)
  if (accessMode === 'private' && !c.get('isAuthenticated')) {
    return c.json({ error: '当前处于私密模式，请先登录解锁' }, 401)
  }
  await next()
}
