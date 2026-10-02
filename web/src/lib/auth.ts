const AUTH_TOKEN_KEY = 'wireshed_auth_token'
const PREV_AUTH_TOKEN_KEY = 'wireshed_pre_impersonation_token'
const DEVICE_ID_KEY = 'wireshed_device_id'
const IMPERSONATED_KEY = 'wireshed_is_impersonating'
const ENDPOINT_TOKENS_KEY = 'wireshed_endpoint_tokens'

export function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY)
}

export function setAuthToken(token: string, impersonating = false): void {
  if (impersonating) {
    const current = localStorage.getItem(AUTH_TOKEN_KEY)
    if (current && localStorage.getItem(IMPERSONATED_KEY) !== 'true') {
      localStorage.setItem(PREV_AUTH_TOKEN_KEY, current)
    }
    localStorage.setItem(AUTH_TOKEN_KEY, token)
    localStorage.setItem(IMPERSONATED_KEY, 'true')
    return
  }
  localStorage.setItem(AUTH_TOKEN_KEY, token)
  localStorage.removeItem(IMPERSONATED_KEY)
  localStorage.removeItem(PREV_AUTH_TOKEN_KEY)
}

export function clearAuthToken(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY)
  localStorage.removeItem(IMPERSONATED_KEY)
  localStorage.removeItem(PREV_AUTH_TOKEN_KEY)
}

export function exitImpersonation(): boolean {
  const prev = localStorage.getItem(PREV_AUTH_TOKEN_KEY)
  localStorage.removeItem(IMPERSONATED_KEY)
  localStorage.removeItem(PREV_AUTH_TOKEN_KEY)
  if (prev) {
    localStorage.setItem(AUTH_TOKEN_KEY, prev)
    return true
  }
  localStorage.removeItem(AUTH_TOKEN_KEY)
  return false
}

export function isImpersonating(): boolean {
  return localStorage.getItem(IMPERSONATED_KEY) === 'true'
}

export function getDeviceID(): string {
  let devId = localStorage.getItem(DEVICE_ID_KEY)
  if (!devId) {
    devId = 'dev_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
    localStorage.setItem(DEVICE_ID_KEY, devId)
  }
  return devId
}

export function getStoredTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(ENDPOINT_TOKENS_KEY) || '{}') as Record<string, string>
  } catch {
    return {}
  }
}

export function saveEndpointToken(slug: string, token: string): void {
  const tokens = getStoredTokens()
  tokens[slug] = token
  localStorage.setItem(ENDPOINT_TOKENS_KEY, JSON.stringify(tokens))
  localStorage.setItem('wireshed_bridge_token:' + slug, token)
}

export function getEndpointToken(slug: string): string | undefined {
  return getStoredTokens()[slug] || localStorage.getItem('wireshed_bridge_token:' + slug) || undefined
}
