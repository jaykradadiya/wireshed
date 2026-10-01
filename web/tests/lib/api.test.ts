import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createEndpoint,
  EVENT_PAGE_SIZE,
  getAdminKey,
  listEndpoints,
  listEvents,
  replayEvent,
  setAdminKey,
} from '@/lib/api'

describe('api client', () => {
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
    setAdminKey('test-key')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('stores and reads admin key', () => {
    expect(getAdminKey()).toBe('test-key')
    setAdminKey('other')
    expect(getAdminKey()).toBe('other')
  })

  it('sends admin key and parses endpoint list', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        endpoints: [{ id: '1', name: 'a', slug: 'a', forward_to: '', is_active: true, created_at: '' }],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const endpoints = await listEndpoints()
    expect(endpoints).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledOnce()
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('X-Admin-Key')).toBe('test-key')
  })

  it('posts create endpoint body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        endpoint: { id: '1', name: 'n', slug: 's', forward_to: '', is_active: true, created_at: '' },
        public_url: 'http://localhost/h/s',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await createEndpoint({ name: 'n', slug: 's' })
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/v1/endpoints')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ name: 'n', slug: 's' })
  })

  it('throws on non-ok responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        statusText: 'Unauthorized',
        text: async () => '{"error":"unauthorized"}',
      }),
    )
    await expect(replayEvent('evt')).rejects.toThrow(/unauthorized/)
  })

  it('lists events with limit and offset query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await listEvents('demo', { limit: EVENT_PAGE_SIZE, offset: 50 })
    const [path] = fetchMock.mock.calls[0] as [string]
    expect(path).toBe('/v1/endpoints/demo/events?limit=50&offset=50')
  })

  it('prefixes requests with VITE_API_BASE_URL', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ endpoints: [] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await listEndpoints()
    const [path] = fetchMock.mock.calls[0] as [string]
    expect(path).toBe('https://api.example.com/v1/endpoints')
  })
})
