document.addEventListener('DOMContentLoaded', () => {
  const forwardedEl = document.getElementById('stat-forwarded')
  const errorsEl = document.getElementById('stat-errors')

  if (chrome?.runtime?.sendMessage) {
    chrome.runtime.sendMessage({ action: 'get_stats' }, (response) => {
      if (response && response.stats) {
        if (forwardedEl) forwardedEl.textContent = String(response.stats.forwardCount || 0)
        if (errorsEl) errorsEl.textContent = String(response.stats.errorCount || 0)
      }
    })
  }
})
