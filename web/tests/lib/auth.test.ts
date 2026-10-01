import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearAuthToken,
  getAuthToken,
  getDeviceID,
  getEndpointToken,
  isImpersonating,
  saveEndpointToken,
  setAuthToken,
} from '@/lib/auth'

describe('auth utilities', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
      clear: () => {
        store.clear()
      },
    })
  })

  it('manages auth tokens and impersonation state', () => {
    expect(getAuthToken()).toBeNull()
    expect(isImpersonating()).toBe(false)

    setAuthToken('test-token-123', true)
    expect(getAuthToken()).toBe('test-token-123')
    expect(isImpersonating()).toBe(true)

    setAuthToken('regular-token', false)
    expect(getAuthToken()).toBe('regular-token')
    expect(isImpersonating()).toBe(false)

    clearAuthToken()
    expect(getAuthToken()).toBeNull()
    expect(isImpersonating()).toBe(false)
  })

  it('generates and persists device ID', () => {
    const dev1 = getDeviceID()
    expect(dev1).toBeTruthy()
    expect(dev1.startsWith('dev_')).toBe(true)

    const dev2 = getDeviceID()
    expect(dev2).toBe(dev1)
  })

  it('manages capability tokens per endpoint slug', () => {
    expect(getEndpointToken('demo-slug')).toBeUndefined()

    saveEndpointToken('demo-slug', 'ws_sec_abc123')
    expect(getEndpointToken('demo-slug')).toBe('ws_sec_abc123')
  })
})
