import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearScope, loadScope, saveScope } from '@/lib/scope'

describe('scope prefs', () => {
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

  it('round-trips scope ids', () => {
    expect(loadScope()).toEqual({
      organizationId: null,
      workspaceId: null,
    })
    saveScope({
      organizationId: 'org-1',
      workspaceId: 'ws-1',
    })
    expect(loadScope()).toEqual({
      organizationId: 'org-1',
      workspaceId: 'ws-1',
    })
    clearScope()
    expect(loadScope().organizationId).toBeNull()
  })
})
