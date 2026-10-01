import type { AckFrame, BridgeFrame, DispatchFrame } from '../types'

export type BridgeHandlers = {
  onDispatch?: (frame: DispatchFrame) => void
  onFrame?: (frame: BridgeFrame) => void
  onStatus?: (connected: boolean) => void
}

const SKIP_FORWARD_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'transfer-encoding',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'upgrade',
  'cookie',
  'origin',
  'referer',
])

function wsURL(slug: string, token: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = window.location.host
  const qs = new URLSearchParams({ slug, token })
  return `${proto}//${host}/v1/bridge?${qs.toString()}`
}

function resolveForwardURL(forwardTo: string): string {
  try {
    const target = new URL(forwardTo, window.location.origin)
    const pageHost = window.location.hostname
    const apiPorts = new Set(['8080', ''])
    const localHosts = new Set(['localhost', '127.0.0.1', '::1'])

    if (target.host === window.location.host) {
      return `${target.pathname}${target.search}`
    }

    if (
      localHosts.has(pageHost) &&
      localHosts.has(target.hostname) &&
      apiPorts.has(target.port || (target.protocol === 'https:' ? '443' : '80'))
    ) {
      return `${target.pathname}${target.search}`
    }
  } catch {
    return forwardTo
  }
  return forwardTo
}

export class BridgeClient {
  private ws: WebSocket | null = null
  private forwarding = false
  private handlers: BridgeHandlers
  private slug: string
  private token: string

  constructor(slug: string, token: string, handlers: BridgeHandlers) {
    this.slug = slug
    this.token = token
    this.handlers = handlers
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }
    const ws = new WebSocket(wsURL(this.slug, this.token))
    this.ws = ws
    ws.onopen = () => this.handlers.onStatus?.(true)
    ws.onclose = () => this.handlers.onStatus?.(false)
    ws.onerror = () => this.handlers.onStatus?.(false)
    ws.onmessage = (ev) => {
      void this.handleMessage(String(ev.data))
    }
  }

  disconnect(): void {
    this.ws?.close()
    this.ws = null
    this.handlers.onStatus?.(false)
  }

  setForwarding(enabled: boolean): void {
    this.forwarding = enabled
  }

  private async handleMessage(raw: string): Promise<void> {
    let frame: BridgeFrame
    try {
      frame = JSON.parse(raw) as BridgeFrame
    } catch {
      return
    }
    this.handlers.onFrame?.(frame)
    if (frame.type === 'event:dispatch') {
      const dispatch = frame as DispatchFrame
      this.handlers.onDispatch?.(dispatch)
      if (!this.forwarding) {
        this.sendSkipAck(dispatch.event_id, 'local forwarding disabled')
        return
      }
      if (!dispatch.forward_to?.trim()) {
        this.sendSkipAck(dispatch.event_id, 'forward_to not set')
        return
      }
      await this.forward(dispatch)
    }
  }

  private sendSkipAck(eventId: string, error: string): void {
    const ack: AckFrame = {
      type: 'event:ack',
      event_id: eventId,
      status_code: 0,
      headers: {},
      body: '',
      duration_ms: 0,
      error,
    }
    this.send(ack)
  }

  private async forward(frame: DispatchFrame): Promise<void> {
    const started = performance.now()
    const headers = new Headers()
    for (const [k, v] of Object.entries(frame.headers ?? {})) {
      if (SKIP_FORWARD_HEADERS.has(k.toLowerCase())) {
        continue
      }
      try {
        headers.set(k, v)
      } catch {
        continue
      }
    }
    const url = resolveForwardURL(frame.forward_to)
    try {
      const res = await fetch(url, {
        method: frame.method || 'POST',
        headers,
        body: frame.raw_body,
        mode: 'cors',
      })
      const body = await res.text()
      const responseHeaders: Record<string, string> = {}
      res.headers.forEach((value, key) => {
        responseHeaders[key] = value
      })
      const ack: AckFrame = {
        type: 'event:ack',
        event_id: frame.event_id,
        status_code: res.status,
        headers: responseHeaders,
        body,
        duration_ms: Math.round(performance.now() - started),
      }
      this.send(ack)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'forward failed'
      const ack: AckFrame = {
        type: 'event:ack',
        event_id: frame.event_id,
        status_code: 0,
        headers: {},
        body: '',
        duration_ms: Math.round(performance.now() - started),
        error:
          message === 'Failed to fetch'
            ? 'Failed to fetch (CORS or unreachable forward_to — use a local app URL with CORS, or /h/… via the dashboard origin)'
            : message,
      }
      this.send(ack)
    }
  }

  private send(payload: AckFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }
}
