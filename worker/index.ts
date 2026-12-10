import { Hono } from 'hono'
import { metaRoutes } from './routes/meta'
import { iconRoutes } from './routes/icon'
import { wallpaperRoutes } from './routes/wallpaper'
import { searchRoutes } from './routes/search'
import { weatherRoutes } from './routes/weather'
import { calendarRoutes } from './routes/calendar'
import { webdavRoutes } from './routes/webdav'
import type { AppEnv } from './types'

const app = new Hono<AppEnv>().basePath('/api')

app.get('/health', (c) => c.json({ ok: true, mode: 'local-first', timestamp: Date.now() }))

app.route('/meta', metaRoutes)
app.route('/icon', iconRoutes)
app.route('/wallpaper', wallpaperRoutes)
app.route('/search', searchRoutes)
app.route('/weather', weatherRoutes)
app.route('/calendar', calendarRoutes)
app.route('/webdav', webdavRoutes)

app.notFound((c) => c.json({ error: 'API endpoint not found' }, 404))

app.onError((err, c) => {
  console.error('Worker API error:', err)
  return c.json({ error: '服务器内部错误' }, 500)
})

export default {
  fetch: app.fetch,
}
