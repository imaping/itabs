export interface WorkerBindings {
  /** 可选：和风天气 API Key（不配置时自动回退免费 Open-Meteo） */
  QWEATHER_KEY?: string
  /** 可选：和风天气自定义 API Host */
  QWEATHER_API_HOST?: string
}

export type AppEnv = {
  Bindings: WorkerBindings
}
