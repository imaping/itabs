import { Hono } from 'hono'
import { getBingWallpapers } from '../jobs/bing'
import type { AppEnv } from '../types'

export const wallpaperRoutes = new Hono<AppEnv>()

wallpaperRoutes.get('/bing', async (c) => {
  const items = await getBingWallpapers(c.env)
  return c.json({ items })
})
