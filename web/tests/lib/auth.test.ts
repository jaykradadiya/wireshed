import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearAuthToken,
  exitImpersonation,
  getAuthToken,
  getDeviceID,
  getEndpointToken,
  getStorage,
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

    setAuthToken('admin-token', false)
    expect(getAuthToken()).toBe('admin-token')

    setAuthToken('impersonation-token', true)
    expect(getAuthToken()).toBe('impersonation-token')
    expect(isImpersonating()).toBe(true)

    expect(exitImpersonation()).toBe(true)
    expect(getAuthToken()).toBe('admin-token')
    expect(isImpersonating()).toBe(false)

    setAuthToken('regular-token', false)
    expect(getAuthToken()).toBe('regular-token')
    expect(isImpersonating()).toBe(false)

    clearAuthToken()
    expect(getAuthToken()).toBeNull()
    expect(isImpersonating()).toBe(false)
  })

  it('exits impersonation without prior admin token by clearing session', () => {
    setAuthToken('only-impersonation', true)
    expect(exitImpersonation()).toBe(false)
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

  it('handles environment without localStorage gracefully with stable device ID', () => {
    vi.stubGlobal('localStorage', undefined)
    vi.stubGlobal('window', {})
    expect(getStorage()).toBeNull()
    expect(getAuthToken()).toBeNull()
    const dev1 = getDeviceID()
    expect(dev1).toBeTruthy()
    const dev2 = getDeviceID()
    expect(dev2).toBe(dev1)
  })

  it('safely handles storage write throws without crashing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {
        throw new Error('SecurityError')
      },
    })
    expect(() => setAuthToken('token-123')).not.toThrow()
    expect(() => clearAuthToken()).not.toThrow()
    expect(() => saveEndpointToken('ep-1', 'tok')).not.toThrow()
  })
})
