import { normalizeQWeatherHost, resolveQWeatherConfig, type QWeatherConfig } from '@shared/qweather'

/**
 * 浏览器扩展内的和风天气配置（仅保存在用户本机 localStorage，不上传任何服务器）。
 * Web 站点模式下天气由服务端 Worker 处理，配置来自服务端环境变量，本文件不参与。
 */
const STORAGE_KEY = 'itabs_qweather_config_v1'

export interface QWeatherUserForm {
  key: string
  host: string
}

const EMPTY_FORM: QWeatherUserForm = { key: '', host: '' }

export function readQWeatherUserForm(): QWeatherUserForm {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY_FORM }
    const parsed = JSON.parse(raw) as Partial<QWeatherUserForm>
    return {
      key: typeof parsed.key === 'string' ? parsed.key.trim() : '',
      host: typeof parsed.host === 'string' ? normalizeQWeatherHost(parsed.host) : '',
    }
  } catch {
    return { ...EMPTY_FORM }
  }
}

/**
 * 保存配置（自动规范化 Host，去掉协议头与尾部斜杠）；返回规范化后的实际存储值
 */
export function saveQWeatherUserConfig(form: QWeatherUserForm): QWeatherUserForm {
  const next: QWeatherUserForm = {
    key: form.key.trim(),
    host: normalizeQWeatherHost(form.host),
  }
  try {
    if (next.key) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // 忽略写入异常（隐私模式配额等）
  }
  return next
}

export function clearQWeatherUserConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 忽略删除异常
  }
}

/**
 * 解析当前生效的和风天气配置；未填写 Key 时返回 null（天气走免费 Open-Meteo）
 */
export function getActiveQWeatherConfig(): QWeatherConfig | null {
  const form = readQWeatherUserForm()
  return resolveQWeatherConfig(form.key, form.host)
}

export function hasQWeatherUserConfig(): boolean {
  return getActiveQWeatherConfig() !== null
}
