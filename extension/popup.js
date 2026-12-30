document.addEventListener('DOMContentLoaded', () => {
  const isTabMode = window.location.search.includes('mode=tab')
  const btnExpand = document.getElementById('btn-expand')

  if (isTabMode) {
    document.body.classList.add('tab')
    document.title = 'WireShed Interceptor — Live Inspector'
  }

  if (btnExpand) {
    btnExpand.addEventListener('click', () => {
      const fullUrl = chrome.runtime.getURL('popup.html?mode=tab')
      if (chrome?.tabs?.create) {
        chrome.tabs.create({ url: fullUrl })
      } else {
        window.open(fullUrl, '_blank')
      }
    })
  }

  const mForwarded = document.getElementById('m-forwarded')
  const mSuccess = document.getElementById('m-success')
  const mSpeed = document.getElementById('m-speed')
  const mErrors = document.getElementById('m-errors')
  const targetCard = document.getElementById('target-card')
  const targetUrl = document.getElementById('target-url')
  const targetTime = document.getElementById('target-time')
  const btnPing = document.getElementById('btn-ping')
  const pingFeedback = document.getElementById('ping-feedback')
  const logList = document.getElementById('log-list')
  const btnClear = document.getElementById('btn-clear')
  const btnCopyLogs = document.getElementById('btn-copy-logs')

  let currentTargetUrl = ''
  let currentLogs = []
  let currentStats = {}

  function formatRelative(iso) {
    if (!iso) return ''
    const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
    if (diff < 5) return 'just now'
    if (diff < 60) return `${diff}s ago`
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    return `${Math.floor(diff / 3600)}h ago`
  }

  function cleanPath(rawUrl) {
    try {
      const u = new URL(rawUrl)
      return u.pathname + (u.search || '')
    } catch {
      return rawUrl
    }
  }

  function diagnosticHost(rawUrl) {
    try { return new URL(rawUrl).host } catch { return 'unknown target' }
  }

  function safeError(raw) {
    return String(raw || '').replace(/https?:\/\/[^\s]+/g, (value) => {
      try { return new URL(value).host } catch { return '[redacted URL]' }
    })
  }

  function generateCurl(item) {
    let curl = `curl -X ${item.method || 'POST'} '${item.url}'`
    if (item.headers && typeof item.headers === 'object') {
      for (const [k, v] of Object.entries(item.headers)) {
        curl += ` \\\n  -H '${k}: ${v}'`
      }
    }
    const payload = item.body || item.body_preview || ''
    if (payload) {
      const escaped = payload.replace(/'/g, "'\\''")
      curl += ` \\\n  --data '${escaped}'`
    }
    return curl
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const STATUS_TEXT = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content' }

  function highlightJson(text) {
    const re = /"(?:\\.|[^"\\])*"(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g
    let out = ''
    let last = 0
    let m
    while ((m = re.exec(text))) {
      const cls = m[0][0] === '"' ? (m[1] ? 'k' : 's') : /^[-\d]/.test(m[0]) ? 'n' : 'b'
      out += esc(text.slice(last, m.index)) + `<span class="j-${cls}">${esc(m[0])}</span>`
      last = re.lastIndex
    }
    return out + esc(text.slice(last))
  }

  const eventName = (item) => `${item.method || 'POST'} ${String(item.url).replace(/^https?:\/\//, '')}`

  const tList = document.getElementById('t-list')
  const tMain = document.getElementById('t-main')
  let selectedId = null

  if (isTabMode) {
    // Move the existing nodes (and their handlers / live updates) into the tab layout
    document.getElementById('t-actions')?.append(btnCopyLogs, btnClear)
    document.getElementById('t-right')?.append(document.querySelector('.metrics-grid'), document.querySelector('.nav-actions a'))
    document.getElementById('t-ver').textContent = 'v' + (chrome.runtime?.getManifest?.().version || '')
  }

  function renderTab() {
    const logs = currentLogs
    if (!logs.length) {
      tList.innerHTML = ''
      tMain.innerHTML = '<div class="empty-state">No webhook forwards captured yet<div class="empty-sub">Forward events from the WireShed dashboard to inspect and replay them here.</div></div>'
      return
    }
    const item = logs.find((l) => l.id === selectedId) || logs[0]
    selectedId = item.id

    tList.innerHTML = logs.map((l) => {
      const ok = l.status_code >= 200 && l.status_code < 400
      const color = ok ? 'var(--success)' : 'var(--danger)'
      const code = l.status_code === 0 ? 'ERR' : `${l.status_code}${STATUS_TEXT[l.status_code] ? ' ' + STATUS_TEXT[l.status_code] : ''}`
      const time = new Date(l.timestamp).toLocaleTimeString([], { hour12: false })
      return `<div class="t-card${l.id === item.id ? ' active' : ''}" data-id="${esc(l.id)}">
        <div class="t-status" style="color:${color}">● ${ok ? 'FORWARDED' : 'FAILED'} (${esc(code)})</div>
        <div class="t-name">${esc(eventName(l))}</div>
        <div class="t-meta">${time} • ${l.duration_ms}ms</div>
      </div>`
    }).join('')
    tList.querySelectorAll('.t-card').forEach((el) => el.addEventListener('click', () => {
      selectedId = el.dataset.id
      renderTab()
    }))

    const raw = item.body || item.body_preview || ''
    let bodyHtml = raw ? esc(raw) : '(Empty body)'
    try { bodyHtml = highlightJson(JSON.stringify(JSON.parse(raw), null, 2)) } catch { /* show raw text */ }
    const headers = item.headers && Object.keys(item.headers).length ? JSON.stringify(item.headers, null, 2) : '(No custom headers)'

    tMain.innerHTML = `
      <div class="t-head">
        <div>
          <h2>${esc(eventName(item))}</h2>
          <div class="t-sub">Delivered to: <code>${esc(item.url)}</code></div>
          ${item.event_id ? `<div class="t-sub">Event ID: <code>${esc(item.event_id)}</code></div>` : ''}
        </div>
        <div class="t-btns">
          <button type="button" class="btn-action" id="t-curl">Copy cURL</button>
          <button type="button" class="btn-action" id="t-body">Copy body</button>
          <button type="button" class="btn-replay" id="t-replay">⟳ Replay to Localhost</button>
        </div>
      </div>
      ${item.error ? `<div class="detail-section error-banner" style="margin-bottom:14px">⚠ ${esc(item.error)}</div>` : ''}
      <div class="code-box t-code">${bodyHtml}</div>
      <div class="detail-label">Request Headers</div>
      <div class="code-box t-code">${esc(headers)}</div>`

    const copy = (btn, text) => navigator.clipboard.writeText(text).then(() => {
      const label = btn.textContent
      btn.textContent = 'Copied!'
      setTimeout(() => { btn.textContent = label }, 1500)
    })
    document.getElementById('t-curl').addEventListener('click', (e) => copy(e.currentTarget, generateCurl(item)))
    document.getElementById('t-body').addEventListener('click', (e) => copy(e.currentTarget, raw))
    document.getElementById('t-replay').addEventListener('click', (e) => {
      e.currentTarget.disabled = true
      e.currentTarget.textContent = 'Replaying…'
      chrome.runtime.sendMessage(
        { action: 'forward', payload: { method: item.method, url: item.url, headers: item.headers, raw_body: raw, raw_body_base64: item.body_base64, event_id: item.event_id } },
        () => { selectedId = null; loadData() } // new entry lands on top; select it
      )
    })
  }

  function render(stats, logs) {
    currentStats = stats || {}
    currentLogs = Array.isArray(logs) ? logs : []
    const total = stats.forwardCount || 0
    const errs = stats.errorCount || 0
    const succ = stats.successCount || 0
    const totalMs = stats.totalDurationMs || 0

    if (mForwarded) mForwarded.textContent = String(total)
    if (mErrors) {
      mErrors.textContent = String(errs)
      mErrors.style.color = errs > 0 ? 'var(--danger)' : 'var(--text)'
    }
    if (mSuccess) {
      const rate = total > 0 ? Math.round((succ / total) * 100) : 100
      mSuccess.textContent = `${rate}%`
      mSuccess.style.color = rate >= 90 ? 'var(--success)' : rate >= 70 ? 'var(--warning)' : 'var(--danger)'
    }
    if (mSpeed) {
      const avg = total > 0 ? Math.round(totalMs / total) : 0
      mSpeed.textContent = `${avg}ms`
    }

    if (isTabMode) return renderTab()

    if (targetCard && targetUrl && targetTime) {
      if (stats.lastUrl) {
        currentTargetUrl = stats.lastUrl
        targetCard.style.display = 'block'
        targetUrl.textContent = stats.lastUrl
        targetTime.textContent = formatRelative(stats.lastForwardedAt)
      } else {
        targetCard.style.display = 'none'
      }
    }

    if (logList) {
      if (!logs || logs.length === 0) {
        logList.innerHTML = `
          <div class="empty-state">
            <svg class="empty-icon" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 11V4h16v7"></path>
              <path d="M4 11l3 7h10l3-7"></path>
              <line x1="10" y1="14" x2="14" y2="14"></line>
            </svg>
            <div style="font-weight: 500; color: var(--text);">No webhook forwards captured yet</div>
            <div class="empty-sub">Forward events from <strong style="color: var(--text);">wireshed.jayradadiya.workers.dev</strong> to view live traffic here.</div>
          </div>
        `
        return
      }

      logList.innerHTML = ''
      logs.forEach((item, index) => {
        const itemEl = document.createElement('div')
        itemEl.className = 'log-item' + (index === 0 ? ' open' : '') // Open the latest item by default

        const isSuccess = item.status_code >= 200 && item.status_code < 400
        const statusText = item.status_code === 0 ? 'ERR' : String(item.status_code)
        const statusClass = isSuccess ? 'status-success' : 'status-error'

        const formattedHeaders = item.headers && Object.keys(item.headers).length > 0
          ? JSON.stringify(item.headers, null, 2)
          : '(No custom headers)'

        let formattedBody = '(Empty body)'
        const fullPayload = item.body || item.body_preview || ''
        if (fullPayload) {
          try {
            formattedBody = JSON.stringify(JSON.parse(fullPayload), null, 2)
          } catch {
            formattedBody = fullPayload
          }
        }

        const methodUpper = (item.method || 'POST').toUpperCase()
        const methodClass = 'method-' + methodUpper.toLowerCase()

        itemEl.innerHTML = `
          <div class="log-row">
            <div class="log-left">
              <span class="method-tag ${methodClass}">${methodUpper}</span>
              <span class="log-path" title="${item.url}">${cleanPath(item.url)}</span>
            </div>
            <div class="log-right">
              <span class="status-tag ${statusClass}">${statusText}</span>
              <span class="log-ms">${item.duration_ms}ms</span>
              <svg class="chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </div>
          </div>
          <div class="log-details">
            ${item.event_id ? `<div class="detail-section"><div class="detail-label">WireShed Event ID</div><div class="code-box">${item.event_id}</div></div>` : ''}
            ${item.error ? `<div class="detail-section error-banner">⚠ ${item.error}</div>` : ''}
            <div class="detail-section">
              <div class="detail-label">
                <span>Destination URL</span>
                <button class="btn-copy btn-copy-curl">Copy cURL</button>
              </div>
              <div class="code-box">${item.url}</div>
            </div>
            <div class="detail-section">
              <div class="detail-label">
                <span>Request Headers</span>
              </div>
              <div class="code-box">${formattedHeaders}</div>
            </div>
            <div class="detail-section">
              <div class="detail-label">
                <span>Payload Body</span>
                <button class="btn-copy btn-copy-body">Copy Body</button>
              </div>
              <div class="code-box">${formattedBody}</div>
            </div>
          </div>
        `

        // Toggle accordion on row click
        const row = itemEl.querySelector('.log-row')
        row?.addEventListener('click', () => {
          itemEl.classList.toggle('open')
        })

        // Copy cURL
        const copyCurlBtn = itemEl.querySelector('.btn-copy-curl')
        copyCurlBtn?.addEventListener('click', (e) => {
          e.stopPropagation()
          navigator.clipboard.writeText(generateCurl(item)).then(() => {
            copyCurlBtn.textContent = 'Copied!'
            setTimeout(() => {
              copyCurlBtn.textContent = 'Copy cURL'
            }, 1500)
          })
        })

        // Copy Body
        const copyBodyBtn = itemEl.querySelector('.btn-copy-body')
        copyBodyBtn?.addEventListener('click', (e) => {
          e.stopPropagation()
          const payloadToCopy = item.body || item.body_preview || ''
          navigator.clipboard.writeText(payloadToCopy).then(() => {
            copyBodyBtn.textContent = 'Copied!'
            setTimeout(() => {
              copyBodyBtn.textContent = 'Copy Body'
            }, 1500)
          })
        })

        logList.appendChild(itemEl)
      })
    }
  }

  if (btnCopyLogs) {
    btnCopyLogs.addEventListener('click', async () => {
      const lines = [
        'WireShed Interceptor diagnostics (request bodies and headers omitted)',
        `Captured: ${currentStats.forwardCount || 0} · Success: ${currentStats.successCount || 0} · Errors: ${currentStats.errorCount || 0}`,
        ...currentLogs.map((item) => [
          item.timestamp || 'unknown time',
          `event_id=${item.event_id || 'not available'}`,
          `${item.method || 'POST'} ${diagnosticHost(item.url || '')}`,
          `status=${item.status_code ?? 0}`,
          `duration_ms=${item.duration_ms ?? 0}`,
          item.error ? `error=${safeError(item.error)}` : '',
        ].filter(Boolean).join(' | ')),
      ]
      const originalText = btnCopyLogs.textContent
      try {
        await navigator.clipboard.writeText(lines.join('\n'))
        btnCopyLogs.textContent = 'Copied!'
      } catch {
        btnCopyLogs.textContent = 'Copy failed'
      }
      setTimeout(() => { btnCopyLogs.textContent = originalText }, 1500)
    })
  }

  function loadData() {
    if (chrome?.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ action: 'get_stats' }, (response) => {
        if (response && response.stats) {
          render(response.stats, response.recentLogs || [])
        }
      })
    }
  }

  if (btnPing && pingFeedback) {
    btnPing.addEventListener('click', () => {
      if (!currentTargetUrl) return
      btnPing.textContent = 'Pinging…'
      pingFeedback.style.display = 'block'
      pingFeedback.style.color = 'var(--muted)'
      pingFeedback.textContent = 'Checking connectivity to ' + currentTargetUrl + '…'

      chrome.runtime.sendMessage({ action: 'ping_target', url: currentTargetUrl }, (res) => {
        btnPing.textContent = 'Ping'
        if (res && res.ok) {
          pingFeedback.style.color = 'var(--success)'
          pingFeedback.textContent = `● Reachable (${res.duration_ms}ms response from localhost)`
        } else {
          pingFeedback.style.color = 'var(--danger)'
          pingFeedback.textContent = `● Unreachable: ${res?.error || 'Local server offline'}`
        }
      })
    })
  }

  if (btnClear) {
    btnClear.addEventListener('click', () => {
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ action: 'clear_stats' }, (response) => {
          if (response && response.stats) {
            render(response.stats, response.recentLogs || [])
          }
        })
      }
    })
  }

  loadData()
})
