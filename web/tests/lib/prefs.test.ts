import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPrefs,
  loadBridgeEnabled,
  loadForwarding,
  loadToken,
  saveBridgeEnabled,
  saveForwarding,
  saveToken,
} from '@/lib/prefs'

describe('prefs', () => {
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
    })
  })

  it('round-trips token and clearing', () => {
    expect(loadToken('demo')).toBe('')
    saveToken('demo', 'ws_sec_abc')
    expect(loadToken('demo')).toBe('ws_sec_abc')
    clearPrefs('demo')
    expect(loadToken('demo')).toBe('')
  })

  it('defaults bridge enabled and persists flags', () => {
    expect(loadBridgeEnabled('demo')).toBe(true)
    saveBridgeEnabled('demo', false)
    expect(loadBridgeEnabled('demo')).toBe(false)
    expect(loadForwarding('demo')).toBe(false)
    saveForwarding('demo', true)
    expect(loadForwarding('demo')).toBe(true)
  })
})
