const AUTH_TOKEN_KEY = 'wireshed_auth_token'
const PREV_AUTH_TOKEN_KEY = 'wireshed_pre_impersonation_token'
const DEVICE_ID_KEY = 'wireshed_device_id'
const IMPERSONATED_KEY = 'wireshed_is_impersonating'
const ENDPOINT_TOKENS_KEY = 'wireshed_endpoint_tokens'

let inMemoryDeviceId: string | null = null

function makeDeviceId(): string {
  return 'dev_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

export function getStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage
    }
  } catch {}
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined' && typeof window.localStorage.getItem === 'function') {
      return window.localStorage
    }
  } catch {}
  return null
}

export function getAuthToken(): string | null {
  return getStorage()?.getItem(AUTH_TOKEN_KEY) ?? null
}

export function setAuthToken(token: string, impersonating = false): void {
  const s = getStorage()
  if (!s) return
  try {
    if (impersonating) {
      const current = s.getItem(AUTH_TOKEN_KEY)
      if (current && s.getItem(IMPERSONATED_KEY) !== 'true') {
        s.setItem(PREV_AUTH_TOKEN_KEY, current)
      }
      s.setItem(AUTH_TOKEN_KEY, token)
      s.setItem(IMPERSONATED_KEY, 'true')
      return
    }
    s.setItem(AUTH_TOKEN_KEY, token)
    s.removeItem(IMPERSONATED_KEY)
    s.removeItem(PREV_AUTH_TOKEN_KEY)
  } catch {}
}

export function clearAuthToken(): void {
  const s = getStorage()
  if (!s) return
  try {
    s.removeItem(AUTH_TOKEN_KEY)
    s.removeItem(IMPERSONATED_KEY)
    s.removeItem(PREV_AUTH_TOKEN_KEY)
  } catch {}
}

export function exitImpersonation(): boolean {
  const s = getStorage()
  if (!s) return false
  try {
    const prev = s.getItem(PREV_AUTH_TOKEN_KEY)
    s.removeItem(IMPERSONATED_KEY)
    s.removeItem(PREV_AUTH_TOKEN_KEY)
    if (prev) {
      s.setItem(AUTH_TOKEN_KEY, prev)
      return true
    }
    s.removeItem(AUTH_TOKEN_KEY)
  } catch {}
  return false
}

export function isImpersonating(): boolean {
  return getStorage()?.getItem(IMPERSONATED_KEY) === 'true'
}

export function getDeviceID(): string {
  const s = getStorage()
  if (!s) {
    if (!inMemoryDeviceId) {
      inMemoryDeviceId = makeDeviceId()
    }
    return inMemoryDeviceId
  }
  try {
    let devId = s.getItem(DEVICE_ID_KEY)
    if (!devId) {
      devId = makeDeviceId()
      s.setItem(DEVICE_ID_KEY, devId)
    }
    return devId
  } catch {
    if (!inMemoryDeviceId) {
      inMemoryDeviceId = makeDeviceId()
    }
    return inMemoryDeviceId
  }
}

export function getStoredTokens(): Record<string, string> {
  const s = getStorage()
  if (!s) return {}
  try {
    return JSON.parse(s.getItem(ENDPOINT_TOKENS_KEY) || '{}') as Record<string, string>
  } catch {
    return {}
  }
}

export function saveEndpointToken(slug: string, token: string): void {
  const s = getStorage()
  if (!s) return
  try {
    const tokens = getStoredTokens()
    tokens[slug] = token
    s.setItem(ENDPOINT_TOKENS_KEY, JSON.stringify(tokens))
    s.setItem('wireshed_bridge_token:' + slug, token)
  } catch {}
}

export function getEndpointToken(slug: string): string | undefined {
  const s = getStorage()
  if (!s) return undefined
  return getStoredTokens()[slug] || s.getItem('wireshed_bridge_token:' + slug) || undefined
}
