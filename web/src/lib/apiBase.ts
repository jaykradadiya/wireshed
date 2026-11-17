import { getAuthToken, getDeviceID, getStorage } from './auth'

const API_BASE_STORAGE_KEY = 'wireshed_api_base_url'

export function getCustomApiBase(): string {
  try {
    return getStorage()?.getItem(API_BASE_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setCustomApiBase(url: string): void {
  const s = getStorage()
  if (!s) return
  const clean = url.trim().replace(/\/+$/, '')
  try {
    if (!clean) {
      s.removeItem(API_BASE_STORAGE_KEY)
    } else {
      s.setItem(API_BASE_STORAGE_KEY, clean)
    }
  } catch {}
}

export function apiBase(): string {
  const custom = getCustomApiBase()
  if (custom) {
    return custom
  }
  const raw = import.meta.env.VITE_API_BASE_URL
  if (typeof raw !== 'string' || !raw.trim()) {
    return ''
  }
  return raw.trim().replace(/\/+$/, '')
}

export function apiURL(path: string): string {
  const base = apiBase()
  const normalized = path.startsWith('/') ? path : `/${path}`
  if (!base) {
    return normalized
  }
  return `${base}${normalized}`
}

// Public ingest URL shown in the UI: the API host when configured, else the page origin.
export function webhookURL(slug: string): string {
  return `${apiBase() || window.location.origin}/h/${slug}`
}

export function bridgeWSURL(slug: string, token: string): string {
  const qs = new URLSearchParams({ slug, token })
  const authToken = getAuthToken()
  if (authToken) {
    qs.set('auth_token', authToken)
  }
  const deviceID = getDeviceID()
  if (deviceID) {
    qs.set('device_id', deviceID)
  }
  const path = `/v1/bridge?${qs.toString()}`
  const base = apiBase()
  if (!base) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}${path}`
  }
  const http = new URL(base)
  const wsProto = http.protocol === 'https:' ? 'wss:' : 'ws:'
  const prefix = http.pathname.replace(/\/+$/, '')
  return `${wsProto}//${http.host}${prefix}${path}`
}
