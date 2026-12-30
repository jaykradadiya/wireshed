import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BridgeClient } from '@/lib/bridge'
import type { DispatchFrame } from '@/types'

type Listener = ((ev?: { data: string }) => void) | null

class MockWebSocket {
  static OPEN = 1
  static CONNECTING = 0
  static instances: MockWebSocket[] = []

  readyState = MockWebSocket.CONNECTING
  sent: string[] = []
  onopen: Listener = null
  onclose: Listener = null
  onerror: Listener = null
  onmessage: Listener = null

  constructor(public url: string) {
    MockWebSocket.instances.push(this)
    queueMicrotask(() => {
      this.readyState = MockWebSocket.OPEN
      this.onopen?.(undefined)
    })
  }

  send(data: string) {
    this.sent.push(data)
  }

  close() {
    this.readyState = 3
    this.onclose?.(undefined)
  }
}

function dispatchFrame(overrides: Partial<DispatchFrame> = {}): DispatchFrame {
  return {
    type: 'event:dispatch',
    event_id: 'evt-1',
    method: 'POST',
    path: '/h/demo',
    headers: { 'content-type': 'application/json', host: 'example.com' },
    query_params: {},
    raw_body: '{"exact":true}',
    forward_to: 'http://127.0.0.1:3000/hook',
    ...overrides,
  }
}

describe('BridgeClient flows', () => {
  beforeEach(() => {
    MockWebSocket.instances = []
    vi.stubGlobal('WebSocket', MockWebSocket)
    vi.stubGlobal('window', {
      location: {
        protocol: 'http:',
        host: 'localhost:5173',
        hostname: 'localhost',
        origin: 'http://localhost:5173',
      },
    })
    vi.stubGlobal('performance', { now: () => 100 })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('connects and reports status', async () => {
    const statuses: boolean[] = []
    const client = new BridgeClient('demo', 'tok', {
      onStatus: (c) => statuses.push(c),
    })
    client.connect()
    await Promise.resolve()
    expect(MockWebSocket.instances[0]?.url).toContain('/v1/bridge?')
    expect(MockWebSocket.instances[0]?.url).toContain('slug=demo')
    expect(statuses).toContain(true)
  })

  it('connects WebSocket to VITE_API_BASE_URL host', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com')
    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    const url = MockWebSocket.instances[0]?.url ?? ''
    expect(url).toContain('wss://api.example.com/v1/bridge?')
    expect(url).toContain('slug=demo')
    expect(url).toContain('token=tok')
  })

  it('acks skip when forwarding disabled', async () => {
    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    await Promise.resolve()
    const ws = MockWebSocket.instances[0]!
    client.setForwarding(false)
    await ws.onmessage?.({ data: JSON.stringify(dispatchFrame()) })
    expect(ws.sent).toHaveLength(1)
    const ack = JSON.parse(ws.sent[0]!)
    expect(ack.error).toBe('local forwarding disabled')
    expect(ack.event_id).toBe('evt-1')
  })

  it('acks skip when forward_to empty', async () => {
    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    await Promise.resolve()
    const ws = MockWebSocket.instances[0]!
    client.setForwarding(true)
    await ws.onmessage?.({
      data: JSON.stringify(dispatchFrame({ forward_to: '' })),
    })
    const ack = JSON.parse(ws.sent[0]!)
    expect(ack.error).toBe('forward_to not set')
  })

  it('forwards exact raw body and acks upstream response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 201,
      text: async () => '{"ok":1}',
      headers: {
        forEach: (fn: (v: string, k: string) => void) => {
          fn('application/json', 'content-type')
        },
      },
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    await Promise.resolve()
    const ws = MockWebSocket.instances[0]!
    client.setForwarding(true)
    void ws.onmessage?.({ data: JSON.stringify(dispatchFrame()) })
    await vi.waitFor(() => {
      expect(ws.sent.length).toBe(1)
    })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://127.0.0.1:3000/hook')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"exact":true}')
    const headers = init.headers as Headers
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('host')).toBeNull()

    const ack = JSON.parse(ws.sent[0]!)
    expect(ack.status_code).toBe(201)
    expect(ack.body).toBe('{"ok":1}')
    expect(ack.type).toBe('event:ack')
  })

  it('forwards the original bytes when the body is not valid text', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, text: async () => '', headers: { forEach: () => {} } })
    vi.stubGlobal('fetch', fetchMock)
    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    await Promise.resolve()
    const ws = MockWebSocket.instances[0]!
    client.setForwarding(true)
    void ws.onmessage?.({
      data: JSON.stringify(dispatchFrame({ raw_body: 'a\ufffd\ufffd', raw_body_base64: 'YQD/' })),
    })
    await vi.waitFor(() => {
      expect(ws.sent.length).toBe(1)
    })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(Array.from(init.body as Uint8Array)).toEqual([0x61, 0x00, 0xff])
  })

  it('acks fetch failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Failed to fetch')))
    const client = new BridgeClient('demo', 'tok', {})
    client.connect()
    await Promise.resolve()
    const ws = MockWebSocket.instances[0]!
    client.setForwarding(true)
    void ws.onmessage?.({ data: JSON.stringify(dispatchFrame()) })
    await vi.waitFor(() => {
      expect(ws.sent.length).toBe(1)
    })
    const ack = JSON.parse(ws.sent[0]!)
    expect(ack.status_code).toBe(0)
    expect(String(ack.error)).toMatch(/Failed to fetch/)
  })
})
