// WireShed Interceptor - Content Script
// Bridges communication between WireShed Web App and the Extension Background Service Worker

(() => {
  const diagnosticError = (raw) => String(raw || '').replace(/https?:\/\/[^\s]+/g, (value) => {
    try { return new URL(value).host } catch { return '[redacted URL]' }
  })
  // Mark the document so the WireShed Web App can synchronously detect the extension
  try {
    document.documentElement.setAttribute('data-wireshed-interceptor', '1.1.0')
  } catch (_) {}

  // Dispatch an event in case the page is already listening
  try {
    window.dispatchEvent(
      new CustomEvent('wireshed:interceptor-ready', {
        detail: { version: '1.1.0' },
      })
    )
  } catch (_) {}

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return
    }

    const { source, type, correlationId, payload, event_id } = event.data

    if (source !== 'wireshed-web') {
      return
    }

    if (type === 'WIRESHED_PING') {
      window.postMessage(
        {
          source: 'wireshed-interceptor',
          type: 'WIRESHED_PONG',
          version: '1.1.0',
        },
        '*'
      )
      return
    }

    if (type === 'WIRESHED_FORWARD_REQUEST') {
      const forwardPayload = {
        ...(payload || {}),
        event_id: payload?.event_id || event_id,
      }
      console.info('[WireShed Interceptor] forwarding request received', {
        event_id: forwardPayload.event_id,
        method: forwardPayload.method,
        target_host: (() => {
          try {
            let u = String(forwardPayload.url || '').trim()
            if (/^:(\d+)/.test(u)) u = 'http://localhost' + u
            else if (!/^https?:\/\//i.test(u)) u = 'http://' + u
            return new URL(u).host
          } catch {
            return 'invalid target'
          }
        })(),
      })
      try {
        if (!chrome?.runtime?.sendMessage) {
          throw new Error('Extension runtime unavailable')
        }
        chrome.runtime.sendMessage(
          { action: 'forward', payload: forwardPayload },
          (response) => {
            const lastError = chrome.runtime.lastError
            const resp =
              lastError || !response
                ? {
                    status_code: 0,
                    headers: {},
                    body: '',
                    duration_ms: 0,
                    error: lastError ? lastError.message || 'Extension runtime communication failed' : 'Extension runtime returned empty response',
                  }
                : response

            console.info('[WireShed Interceptor] forwarding response handed to dashboard', {
              event_id: forwardPayload.event_id,
              status_code: resp.status_code,
              duration_ms: resp.duration_ms,
              error: diagnosticError(resp.error),
            })

            window.postMessage(
              {
                source: 'wireshed-interceptor',
                type: 'WIRESHED_FORWARD_RESPONSE',
                correlationId,
                response: resp,
              },
              '*'
            )
          }
        )
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Extension context invalidated'
        console.warn('[WireShed Interceptor] extension message dispatch failed', { error: errorMsg })
        try {
          document.documentElement.removeAttribute('data-wireshed-interceptor')
        } catch (_) {}
        window.postMessage(
          {
            source: 'wireshed-interceptor',
            type: 'WIRESHED_FORWARD_RESPONSE',
            correlationId,
            response: {
              status_code: 0,
              headers: {},
              body: '',
              duration_ms: 0,
              error: errorMsg,
            },
          },
          '*'
        )
      }
    }
  })
})()
