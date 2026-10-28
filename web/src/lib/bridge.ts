import type { AckFrame, BridgeFrame, DispatchFrame } from '../types'
import { bridgeWSURL } from './apiBase'
import { isInterceptorAvailable, forwardViaInterceptor } from './interceptor'

export type BridgeHandlers = {
  onDispatch?: (frame: DispatchFrame) => void
  onFrame?: (frame: BridgeFrame) => void
  onStatus?: (connected: boolean) => void
}

const SKIP_FORWARD_HEADERS = new Set([
  // Hop-by-hop / connection headers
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
  // Browser-managed headers
  'cookie',
  'origin',
  'referer',
  // CDN / reverse-proxy headers (not meaningful from browser)
  'cdn-loop',
  'cf-connecting-ip',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
  'true-client-ip',
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-request-start',
  'render-proxy-ttl',
  'rndr-id',
  // APM / distributed tracing (injected by infra, not by webhook sender)
  'newrelic',
  'traceparent',
  'tracestate',
  // Browser client-hint headers (set by browser, not forwardable)
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
])

function resolveForwardURL(forwardTo: string): string {
  try {
    const target = new URL(forwardTo, window.location.origin)
    if (target.origin === window.location.origin) {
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
    const ws = new WebSocket(bridgeWSURL(this.slug, this.token))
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

    if (isInterceptorAvailable()) {
      try {
        const result = await forwardViaInterceptor(
          url,
          frame.method || 'POST',
          frame.headers,
          frame.raw_body
        )
        const ack: AckFrame = {
          type: 'event:ack',
          event_id: frame.event_id,
          status_code: result.status_code,
          headers: result.headers,
          body: result.body,
          duration_ms: result.duration_ms,
          error: result.error,
        }
        this.send(ack)
        return
      } catch {
        // Fallback to in-browser fetch if extension communication failed
      }
    }

    const hasBody =
      frame.method !== 'GET' &&
      frame.method !== 'HEAD' &&
      frame.raw_body !== undefined &&
      frame.raw_body !== null
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timeoutId = abortCtrl ? setTimeout(() => abortCtrl.abort(), 15000) : null
    try {
      const res = await fetch(url, {
        method: frame.method || 'POST',
        headers,
        body: hasBody ? frame.raw_body : undefined,
        mode: 'cors',
        signal: abortCtrl?.signal,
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
      const isTimeout = err instanceof Error && err.name === 'AbortError'
      const ack: AckFrame = {
        type: 'event:ack',
        event_id: frame.event_id,
        status_code: 0,
        headers: {},
        body: '',
        duration_ms: Math.round(performance.now() - started),
        error: isTimeout
          ? 'Forward request timed out after 15s (local server unresponsive)'
          : message === 'Failed to fetch'
          ? 'Failed to fetch (CORS or unreachable forward_to — install the WireShed Interceptor extension or enable CORS on your local app)'
          : message,
      }
      this.send(ack)
    } finally {
      if (timeoutId) clearTimeout(timeoutId)
    }
  }

  private send(payload: AckFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }
}
