import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiBase, apiURL, bridgeWSURL } from '@/lib/apiBase'

describe('apiBase', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('returns empty base and relative paths by default', () => {
    expect(apiBase()).toBe('')
    expect(apiURL('/v1/endpoints')).toBe('/v1/endpoints')
  })

  it('prefixes paths when VITE_API_BASE_URL is set', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/')
    expect(apiBase()).toBe('https://api.example.com')
    expect(apiURL('/v1/endpoints')).toBe('https://api.example.com/v1/endpoints')
  })

  it('builds same-origin ws URL when base unset', () => {
    vi.stubGlobal('window', {
      location: { protocol: 'https:', host: 'app.example.com' },
    })
    const url = bridgeWSURL('demo', 'tok')
    expect(url).toContain('wss://app.example.com/v1/bridge?')
    expect(url).toContain('slug=demo')
    expect(url).toContain('token=tok')
  })

  it('builds ws URL from VITE_API_BASE_URL', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com')
    const url = bridgeWSURL('demo', 'tok')
    expect(url).toContain('wss://api.example.com/v1/bridge?')
    expect(url).toContain('slug=demo')
    expect(url).toContain('token=tok')
  })
})
