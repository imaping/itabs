export interface WorkerBindings {
  DB: D1Database
  CACHE: KVNamespace
  MEDIA: R2Bucket
  ACCESS_MODE?: string
  ADMIN_PASSWORD?: string
  JWT_SECRET?: string
  QWEATHER_KEY?: string
  QWEATHER_API_HOST?: string
}

export interface AppVariables {
  isAuthenticated: boolean
}

export type AppEnv = {
  Bindings: WorkerBindings
  Variables: AppVariables
}

export function getAccessMode(env: WorkerBindings): 'public-readonly' | 'private' {
  return env.ACCESS_MODE === 'private' ? 'private' : 'public-readonly'
}
