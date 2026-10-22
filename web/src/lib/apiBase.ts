import { getAuthToken, getDeviceID } from './auth'

const API_BASE_STORAGE_KEY = 'wireshed_api_base_url'

export function getCustomApiBase(): string {
  try {
    const storage =
      typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        ? localStorage
        : typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function'
          ? window.localStorage
          : null
    if (!storage) return ''
    return storage.getItem(API_BASE_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setCustomApiBase(url: string): void {
  if (typeof window === 'undefined') return
  const clean = url.trim().replace(/\/+$/, '')
  if (!clean) {
    localStorage.removeItem(API_BASE_STORAGE_KEY)
  } else {
    localStorage.setItem(API_BASE_STORAGE_KEY, clean)
  }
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
