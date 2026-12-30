// WireShed Interceptor - Background Service Worker (Manifest V3)
// Bypasses browser CORS and Private Network Access limitations using host_permissions: ["<all_urls>"]

const VERSION = '1.2.1'

function base64ToBytes(base64) {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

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
  successCount: 0,
  errorCount: 0,
  totalDurationMs: 0,
  lastForwardedAt: null,
  lastUrl: null,
  lastStatus: null,
}

let recentLogs = []

function diagnosticTarget(raw) {
  try { return new URL(raw).host } catch { return 'invalid target' }
}

function diagnosticError(raw) {
  return String(raw || '').replace(/https?:\/\/[^\s]+/g, (value) => {
    try { return new URL(value).host } catch { return '[redacted URL]' }
  })
}

function restorePersisted() {
  if (chrome.storage?.local) {
    chrome.storage.local.get(['wireshed_stats', 'wireshed_recent_logs'], (data) => {
      if (data.wireshed_stats) {
        stats = Object.assign(stats, data.wireshed_stats)
      }
      if (Array.isArray(data.wireshed_recent_logs)) {
        recentLogs = data.wireshed_recent_logs
      }
    })
  }
}

function persistState() {
  if (chrome.storage?.local) {
    chrome.storage.local.set({
      wireshed_stats: stats,
      wireshed_recent_logs: recentLogs,
    })
  }
}

restorePersisted()

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return false
  }

  if (message.action === 'ping') {
    sendResponse({
      status: 'ok',
      version: VERSION,
      agent: 'wireshed-interceptor',
      stats,
      recentLogs,
    })
    return false
  }

  if (message.action === 'get_stats') {
    sendResponse({
      version: VERSION,
      stats,
      recentLogs,
    })
    return false
  }

  if (message.action === 'clear_stats') {
    stats = {
      forwardCount: 0,
      successCount: 0,
      errorCount: 0,
      totalDurationMs: 0,
      lastForwardedAt: null,
      lastUrl: null,
      lastStatus: null,
    }
    recentLogs = []
    persistState()
    sendResponse({
      status: 'ok',
      stats,
      recentLogs,
    })
    return false
  }

  if (message.action === 'ping_target') {
    const targetUrl = message.url
    if (!targetUrl) {
      sendResponse({ ok: false, error: 'No URL provided' })
      return false
    }
    const started = performance.now()
    fetch(targetUrl, { method: 'GET', mode: 'no-cors' })
      .then(() => {
        sendResponse({ ok: true, duration_ms: Math.round(performance.now() - started) })
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err.message || 'Connection failed' })
      })
    return true
  }

  if (message.action === 'forward') {
    const payload = message.payload || {}
    const { method = 'POST', headers = {}, raw_body, raw_body_base64, event_id } = payload
    let targetUrl = String(payload.url || '').trim()
    const started = performance.now()

    if (!targetUrl) {
      sendResponse({
        status_code: 0,
        headers: {},
        body: '',
        duration_ms: 0,
        error: 'Missing forward URL',
      })
      return false
    }

    if (/^:(\d+)/.test(targetUrl)) {
      targetUrl = 'http://localhost' + targetUrl
    } else if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = 'http://' + targetUrl
    }

    const targetHost = diagnosticTarget(targetUrl)
    console.info('[WireShed Interceptor] forwarding started', { event_id, method, target_host: targetHost })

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

    const bodyStr = typeof raw_body === 'string' ? raw_body : (raw_body ? String(raw_body) : '')
    // Store full body for inspection/copying (capped at 500kB to protect memory)
    const bodyStored = bodyStr.length > 500000 ? bodyStr.slice(0, 500000) : bodyStr
    // Original bytes, kept so a non-text body replays exactly
    const bodyBase64 = raw_body_base64 && raw_body_base64.length <= 200000 ? raw_body_base64 : undefined
    const bodyPreview = bodyStr.length > 4000 ? bodyStr.slice(0, 4000) : bodyStr

    const abortCtrl = new AbortController()
    const timeoutId = setTimeout(() => abortCtrl.abort(), 15000)

    fetch(targetUrl, {
      method,
      headers: reqHeaders,
      body: hasBody ? (raw_body_base64 ? base64ToBytes(raw_body_base64) : raw_body) : undefined,
      signal: abortCtrl.signal,
    })
      .then(async (res) => {
        clearTimeout(timeoutId)
        const bodyText = await res.text()
        const resHeaders = {}
        res.headers.forEach((value, key) => {
          resHeaders[key] = value
        })
        const duration = Math.round(performance.now() - started)

        stats.forwardCount += 1
        if (res.status >= 200 && res.status < 400) {
          stats.successCount += 1
        } else {
          stats.errorCount += 1
        }
        stats.totalDurationMs += duration
        stats.lastForwardedAt = new Date().toISOString()
        stats.lastUrl = targetUrl
        stats.lastStatus = res.status

        recentLogs.unshift({
          id: Date.now() + '-' + Math.random().toString(36).substring(2, 7),
          event_id,
          timestamp: new Date().toISOString(),
          method,
          url: targetUrl,
          status_code: res.status,
          duration_ms: duration,
          headers,
          body: bodyStored,
          body_base64: bodyBase64,
          body_preview: bodyPreview,
          error: '',
        })
        if (recentLogs.length > 15) recentLogs.length = 15
        persistState()
        console.info('[WireShed Interceptor] local response received', { event_id, target_host: targetHost, status_code: res.status, duration_ms: duration })

        sendResponse({
          status_code: res.status,
          headers: resHeaders,
          body: bodyText,
          duration_ms: duration,
          error: '',
        })
      })
      .catch((err) => {
        clearTimeout(timeoutId)
        const duration = Math.round(performance.now() - started)
        const isTimeout = err.name === 'AbortError'
        const errorMsg = isTimeout
          ? 'Forward request timed out after 15s (local server unresponsive)'
          : err.message || String(err)

        stats.forwardCount += 1
        stats.errorCount += 1
        stats.totalDurationMs += duration
        stats.lastForwardedAt = new Date().toISOString()
        stats.lastUrl = targetUrl
        stats.lastStatus = 0

        recentLogs.unshift({
          id: Date.now() + '-' + Math.random().toString(36).substring(2, 7),
          event_id,
          timestamp: new Date().toISOString(),
          method,
          url: targetUrl,
          status_code: 0,
          duration_ms: duration,
          headers,
          body: bodyStored,
          body_base64: bodyBase64,
          body_preview: bodyPreview,
          error: errorMsg,
        })
        if (recentLogs.length > 15) recentLogs.length = 15
        persistState()
        console.warn('[WireShed Interceptor] local forward failed', { event_id, target_host: targetHost, duration_ms: duration, error: diagnosticError(errorMsg) })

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
