export type InterceptorForwardResult = {
  status_code: number
  headers: Record<string, string>
  body: string
  duration_ms: number
  error: string
}

type PendingRequest = {
  resolve: (res: InterceptorForwardResult) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

const pendingRequests = new Map<string, PendingRequest>()
let listenerAttached = false

function ensureListener(): void {
  if (listenerAttached || typeof window === 'undefined') {
    return
  }
  listenerAttached = true

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return
    }
    const { source, type, correlationId, response } = event.data
    if (source !== 'wireshed-interceptor') {
      return
    }

    if (type === 'WIRESHED_FORWARD_RESPONSE' && correlationId) {
      const pending = pendingRequests.get(correlationId)
      if (pending) {
        clearTimeout(pending.timer)
        pendingRequests.delete(correlationId)
        const safeResponse: InterceptorForwardResult =
          response && typeof response === 'object'
            ? (response as InterceptorForwardResult)
            : {
                status_code: 0,
                headers: {},
                body: '',
                duration_ms: 0,
                error: 'Extension runtime returned an empty response',
              }
        pending.resolve(safeResponse)
      }
    }
  })
}

export function isInterceptorAvailable(): boolean {
  if (typeof document === 'undefined') {
    return false
  }
  return document.documentElement.hasAttribute('data-wireshed-interceptor')
}

export async function pingInterceptor(timeoutMs = 150): Promise<boolean> {
  if (isInterceptorAvailable()) {
    return true
  }
  if (typeof window === 'undefined') {
    return false
  }

  return new Promise((resolve) => {
    let resolved = false
    const onMessage = (event: MessageEvent) => {
      if (
        event.source === window &&
        event.data?.source === 'wireshed-interceptor' &&
        event.data?.type === 'WIRESHED_PONG'
      ) {
        if (!resolved) {
          resolved = true
          window.removeEventListener('message', onMessage)
          resolve(true)
        }
      }
    }

    window.addEventListener('message', onMessage)
    window.postMessage({ source: 'wireshed-web', type: 'WIRESHED_PING' }, '*')

    setTimeout(() => {
      if (!resolved) {
        resolved = true
        window.removeEventListener('message', onMessage)
        resolve(isInterceptorAvailable())
      }
    }, timeoutMs)
  })
}

export async function forwardViaInterceptor(
  url: string,
  method: string,
  headers: Record<string, string> | undefined,
  rawBody: string | undefined,
  eventId: string,
  rawBodyBase64?: string,
  timeoutMs = 16500
): Promise<InterceptorForwardResult> {
  ensureListener()

  const correlationId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(correlationId)
      resolve({
        status_code: 0,
        headers: {},
        body: '',
        duration_ms: timeoutMs,
        error: 'Interceptor request timed out',
      })
    }, timeoutMs)

    pendingRequests.set(correlationId, { resolve, reject, timer })

    window.postMessage(
      {
        source: 'wireshed-web',
        type: 'WIRESHED_FORWARD_REQUEST',
        correlationId,
        event_id: eventId,
        payload: {
          event_id: eventId,
          url,
          method,
          headers: headers ?? {},
          raw_body: rawBody,
          raw_body_base64: rawBodyBase64,
        },
      },
      '*'
    )
  })
}
