// WireShed Interceptor - Content Script
// Bridges communication between WireShed Web App and the Extension Background Service Worker

(() => {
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
