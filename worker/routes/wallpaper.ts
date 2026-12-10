import { Hono } from 'hono'
import { getBingWallpapers } from '../jobs/bing'
import type { AppEnv } from '../types'

export const wallpaperRoutes = new Hono<AppEnv>()

wallpaperRoutes.get('/bing', async (c) => {
  const items = await getBingWallpapers()
  c.header('Cache-Control', 'public, max-age=3600, stale-while-revalidate=7200')
  return c.json({ items })
})
