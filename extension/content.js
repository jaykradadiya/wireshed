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

    const { source, type, correlationId, payload } = event.data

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
      console.info('[WireShed Interceptor] forwarding request received', {
        event_id: payload?.event_id,
        method: payload?.method,
        target_host: (() => { try { return new URL(payload?.url).host } catch { return 'invalid target' } })(),
      })
      chrome.runtime.sendMessage(
        { action: 'forward', payload },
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
            event_id: payload?.event_id,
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
    }
  })
})()
