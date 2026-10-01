const TOKEN_PREFIX = 'wireshed_bridge_token:'
const BRIDGE_ENABLED_PREFIX = 'wireshed_bridge_enabled:'
const FORWARDING_PREFIX = 'wireshed_forwarding:'

export function loadToken(slug: string): string {
  return localStorage.getItem(TOKEN_PREFIX + slug) || ''
}

export function saveToken(slug: string, token: string) {
  localStorage.setItem(TOKEN_PREFIX + slug, token)
}

export function clearToken(slug: string) {
  localStorage.removeItem(TOKEN_PREFIX + slug)
}

export function loadBridgeEnabled(slug: string): boolean {
  const raw = localStorage.getItem(BRIDGE_ENABLED_PREFIX + slug)
  if (raw === null) return true
  return raw === '1'
}

export function saveBridgeEnabled(slug: string, value: boolean) {
  localStorage.setItem(BRIDGE_ENABLED_PREFIX + slug, value ? '1' : '0')
}

export function loadForwarding(slug: string): boolean {
  return localStorage.getItem(FORWARDING_PREFIX + slug) === '1'
}

export function saveForwarding(slug: string, value: boolean) {
  localStorage.setItem(FORWARDING_PREFIX + slug, value ? '1' : '0')
}

export function clearPrefs(slug: string) {
  clearToken(slug)
  localStorage.removeItem(BRIDGE_ENABLED_PREFIX + slug)
  localStorage.removeItem(FORWARDING_PREFIX + slug)
}
