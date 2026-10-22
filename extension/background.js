// WireShed Interceptor - Background Service Worker (Manifest V3)
// Bypasses browser CORS and Private Network Access limitations using host_permissions: ["<all_urls>"]

const SKIP_HEADERS = new Set([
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
  'origin',
  'referer',
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
])

let stats = {
  forwardCount: 0,
  errorCount: 0,
  lastForwardedAt: null,
  lastUrl: null,
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return false
  }

  if (message.action === 'ping') {
    sendResponse({
      status: 'ok',
      version: '1.0.0',
      agent: 'wireshed-interceptor',
      stats,
    })
    return false
  }

  if (message.action === 'get_stats') {
    sendResponse({ stats })
    return false
  }

  if (message.action === 'forward') {
    const payload = message.payload || {}
    const { url, method = 'POST', headers = {}, raw_body } = payload
    const started = performance.now()

    if (!url) {
      sendResponse({
        status_code: 0,
        headers: {},
        body: '',
        duration_ms: 0,
        error: 'Missing forward URL',
      })
      return false
    }

    const reqHeaders = new Headers()
    for (const [k, v] of Object.entries(headers)) {
      if (!SKIP_HEADERS.has(k.toLowerCase())) {
        try {
          reqHeaders.set(k, String(v))
        } catch {
          // Ignore invalid browser headers
        }
      }
    }

    const hasBody =
      method !== 'GET' &&
      method !== 'HEAD' &&
      raw_body !== undefined &&
      raw_body !== null

    fetch(url, {
      method,
      headers: reqHeaders,
      body: hasBody ? raw_body : undefined,
    })
      .then(async (res) => {
        const bodyText = await res.text()
        const resHeaders = {}
        res.headers.forEach((value, key) => {
          resHeaders[key] = value
        })
        const duration = Math.round(performance.now() - started)

        stats.forwardCount += 1
        stats.lastForwardedAt = new Date().toISOString()
        stats.lastUrl = url

        sendResponse({
          status_code: res.status,
          headers: resHeaders,
          body: bodyText,
          duration_ms: duration,
          error: '',
        })
      })
      .catch((err) => {
        const duration = Math.round(performance.now() - started)
        const errorMsg = err instanceof Error ? err.message : String(err)

        stats.errorCount += 1
        stats.lastForwardedAt = new Date().toISOString()
        stats.lastUrl = url

        sendResponse({
          status_code: 0,
          headers: {},
          body: '',
          duration_ms: duration,
          error: errorMsg,
        })
      })

    return true // Keep sendResponse open asynchronously
  }

  return false
})
