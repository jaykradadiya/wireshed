import type { AckFrame, BridgeFrame, DispatchFrame } from '../types'
import { bridgeWSURL } from './apiBase'
import { base64ToBytes } from './bytes'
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

function normalizeForwardURL(forwardTo: string): string {
  const trimmed = forwardTo.trim()
  if (/^:(\d+)/.test(trimmed)) {
    return `http://localhost${trimmed}`
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`
  }
  return trimmed
}

function resolveForwardURL(forwardTo: string): string {
  const normalized = normalizeForwardURL(forwardTo)
  try {
    const target = new URL(normalized, window.location.origin)
    if (target.origin === window.location.origin) {
      return `${target.pathname}${target.search}`
    }
    return target.href
  } catch {
    return normalized
  }
}

function diagnosticTarget(raw: string): string {
  try { return new URL(normalizeForwardURL(raw), window.location.origin).host } catch { return 'invalid target' }
}

function diagnosticError(raw?: string): string | undefined {
  return raw?.replace(/https?:\/\/[^\s]+/g, (value) => {
    try { return new URL(value).host } catch { return '[redacted URL]' }
  })
}

export class BridgeClient {
  private ws: WebSocket | null = null
  private forwarding = false
  private handlers: BridgeHandlers
  private slug: string
  private token: string
  private reconnectAttempts = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private pendingAcks: AckFrame[] = []
  private manualDisconnect = false
  private boundOnline: (() => void) | null = null
  private boundVisibility: (() => void) | null = null

  constructor(slug: string, token: string, handlers: BridgeHandlers) {
    this.slug = slug
    this.token = token
    this.handlers = handlers
  }

  connect(): void {
    this.manualDisconnect = false
    this.attachListeners()
    this.setupSocket()
  }

  disconnect(): void {
    this.manualDisconnect = true
    this.stopHeartbeat()
    this.pendingAcks = []
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.detachListeners()
    if (this.ws) {
      const socket = this.ws
      this.ws = null
      socket.close()
    }
    this.handlers.onStatus?.(false)
  }

  private setupSocket(): void {
    if (this.manualDisconnect) return
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }
    try {
      const ws = new WebSocket(bridgeWSURL(this.slug, this.token))
      this.ws = ws
      ws.onopen = () => {
        this.reconnectAttempts = 0
        this.handlers.onStatus?.(true)
        console.info('[WireShed bridge] connected', { endpoint: this.slug })
        this.startHeartbeat()
        this.flushPendingAcks()
      }
      ws.onclose = () => {
        this.stopHeartbeat()
        this.handlers.onStatus?.(false)
        console.warn('[WireShed bridge] disconnected', { endpoint: this.slug })
        this.ws = null
        this.scheduleReconnect()
      }
      ws.onerror = () => {
        this.handlers.onStatus?.(false)
        console.error('[WireShed bridge] websocket error', { endpoint: this.slug })
      }
      ws.onmessage = (ev) => {
        void this.handleMessage(String(ev.data))
      }
    } catch {
      this.handlers.onStatus?.(false)
      this.scheduleReconnect()
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat()
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'client:ping' }))
      }
    }, 15000)
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  private flushPendingAcks(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return
    while (this.pendingAcks.length > 0) {
      const ack = this.pendingAcks.shift()
      if (ack) {
        try {
          this.ws.send(JSON.stringify(ack))
          console.info('[WireShed bridge] queued acknowledgement sent', { event_id: ack.event_id, status_code: ack.status_code })
        } catch {
          this.pendingAcks.unshift(ack)
          break
        }
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect || this.reconnectTimer) return
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts) + Math.random() * 500, 10000)
    this.reconnectAttempts++
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.setupSocket()
    }, delay)
  }

  private attachListeners(): void {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || typeof document === 'undefined' || this.boundOnline) return
    this.boundOnline = () => {
      if (!this.manualDisconnect) {
        this.reconnectAttempts = 0
        this.setupSocket()
      }
    }
    this.boundVisibility = () => {
      if (document.visibilityState === 'visible' && !this.manualDisconnect) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.reconnectAttempts = 0
          this.setupSocket()
        }
      }
    }
    window.addEventListener('online', this.boundOnline)
    document.addEventListener('visibilitychange', this.boundVisibility)
  }

  private detachListeners(): void {
    if (typeof window === 'undefined') return
    if (this.boundOnline) {
      window.removeEventListener('online', this.boundOnline)
      this.boundOnline = null
    }
    if (this.boundVisibility) {
      document.removeEventListener('visibilitychange', this.boundVisibility)
      this.boundVisibility = null
    }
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
    if (frame.type === 'server:pong') {
      return
    }
    this.handlers.onFrame?.(frame)
    if (frame.type === 'event:dispatch') {
      const dispatch = frame as DispatchFrame
      console.info('[WireShed bridge] dispatch received', { event_id: dispatch.event_id, method: dispatch.method })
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
    const target = diagnosticTarget(frame.forward_to)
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
        console.info('[WireShed bridge] forwarding via extension', { event_id: frame.event_id, target_host: target })
        const extensionUrl = normalizeForwardURL(frame.forward_to)
        const result = await forwardViaInterceptor(
          extensionUrl,
          frame.method || 'POST',
          frame.headers,
          frame.raw_body,
          frame.event_id,
          frame.raw_body_base64
        )

        const isExtensionFailure =
          result.error === 'Interceptor request timed out' ||
          result.error === 'Extension context invalidated' ||
          result.error === 'Extension runtime unavailable' ||
          result.error.startsWith('Extension runtime')

        if (isExtensionFailure) {
          console.warn('[WireShed bridge] extension communication failed; falling back to browser fetch', {
            event_id: frame.event_id,
            error: diagnosticError(result.error),
          })
        } else {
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
          console.info('[WireShed bridge] extension response received', { event_id: frame.event_id, status_code: ack.status_code, duration_ms: ack.duration_ms, error: diagnosticError(ack.error) })
          return
        }
      } catch (err) {
        // Fallback to in-browser fetch if extension communication failed
        console.warn('[WireShed bridge] extension handoff failed; falling back to browser fetch', {
          event_id: frame.event_id,
          error: diagnosticError(err instanceof Error ? err.message : String(err)),
        })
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
      console.info('[WireShed bridge] forwarding via browser fetch', { event_id: frame.event_id, target_host: target })
      const res = await fetch(url, {
        method: frame.method || 'POST',
        headers,
        body: hasBody ? (frame.raw_body_base64 ? base64ToBytes(frame.raw_body_base64) : frame.raw_body) : undefined,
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
      console.info('[WireShed bridge] local response received', { event_id: frame.event_id, status_code: ack.status_code, duration_ms: ack.duration_ms })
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
      console.warn('[WireShed bridge] local forward failed', { event_id: frame.event_id, target_host: target, duration_ms: ack.duration_ms, error: diagnosticError(ack.error) })
    } finally {
      if (timeoutId) clearTimeout(timeoutId)
    }
  }

  private send(payload: AckFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload))
        console.info('[WireShed bridge] acknowledgement sent', { event_id: payload.event_id, status_code: payload.status_code })
        return
      } catch {
        // Fallback to queue if send throws
      }
    }
    this.pendingAcks.push(payload)
    console.warn('[WireShed bridge] acknowledgement queued until bridge reconnects', { event_id: payload.event_id, status_code: payload.status_code })
  }
}
