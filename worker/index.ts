import { Hono } from 'hono'
import { attachAuthState } from './middleware/auth'
import { authRoutes } from './routes/auth'
import { workspaceRoutes } from './routes/workspace'
import { metaRoutes } from './routes/meta'
import { iconRoutes } from './routes/icon'
import { mediaRoutes } from './routes/media'
import { wallpaperRoutes } from './routes/wallpaper'
import { searchRoutes } from './routes/search'
import { weatherRoutes } from './routes/weather'
import { calendarRoutes } from './routes/calendar'
import { refreshBingWallpapers } from './jobs/bing'
import type { AppEnv, WorkerBindings } from './types'

const app = new Hono<AppEnv>().basePath('/api')

app.use('*', attachAuthState)

app.get('/health', (c) => c.json({ ok: true, timestamp: Date.now() }))

app.route('/auth', authRoutes)
app.route('/workspace', workspaceRoutes)
app.route('/meta', metaRoutes)
app.route('/icon', iconRoutes)
app.route('/media', mediaRoutes)
app.route('/wallpaper', wallpaperRoutes)
app.route('/search', searchRoutes)
app.route('/weather', weatherRoutes)
app.route('/calendar', calendarRoutes)

app.notFound((c) => c.json({ error: 'API endpoint not found' }, 404))

app.onError((err, c) => {
  console.error('Worker API error:', err)
  return c.json({ error: '服务器内部错误' }, 500)
})

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: WorkerBindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      refreshBingWallpapers(env).catch((err) => {
        console.error('Failed to refresh Bing wallpapers in cron:', err)
      }),
    )
  },
}
