const AUTH_TOKEN_KEY = 'wireshed_auth_token'
const DEVICE_ID_KEY = 'wireshed_device_id'
const IMPERSONATED_KEY = 'wireshed_is_impersonating'
const ENDPOINT_TOKENS_KEY = 'wireshed_endpoint_tokens'

export function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY)
}

export function setAuthToken(token: string, isImpersonating = false): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token)
  if (isImpersonating) {
    localStorage.setItem(IMPERSONATED_KEY, 'true')
  } else {
    localStorage.removeItem(IMPERSONATED_KEY)
  }
}

export function clearAuthToken(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY)
  localStorage.removeItem(IMPERSONATED_KEY)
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
}

export function getEndpointToken(slug: string): string | undefined {
  return getStoredTokens()[slug]
}
