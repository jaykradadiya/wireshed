import subprocess
import os
import time

CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUTPUT_DIR = os.path.abspath("store-assets")
TMP_DIR = "/tmp/cws-generator"
USER_DATA = "/tmp/cws-user-data"

os.makedirs(TMP_DIR, exist_ok=True)
os.makedirs(USER_DATA, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 1. promo-small-440x280.html
promo_small_html = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 440px; height: 280px;
    background: #070a13;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    color: #f8fafc;
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 24px;
  }
  .glow {
    position: absolute;
    width: 320px; height: 180px;
    top: -40px; left: 50%;
    transform: translateX(-50%);
    background: radial-gradient(ellipse at center, rgba(16, 185, 129, 0.22), rgba(14, 165, 233, 0.08), transparent 70%);
    pointer-events: none;
  }
  .header {
    display: flex;
    align-items: center;
    gap: 12px;
    z-index: 1;
  }
  .icon-box {
    width: 44px; height: 44px;
    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 16px rgba(16, 185, 129, 0.35);
  }
  .title-group {
    display: flex;
    flex-direction: column;
  }
  .brand {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #ffffff;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(16, 185, 129, 0.15);
    border: 1px solid rgba(16, 185, 129, 0.3);
    color: #34d399;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    width: fit-content;
    margin-top: 2px;
  }
  .center-content {
    z-index: 1;
    margin: 10px 0;
  }
  .headline {
    font-size: 15px;
    font-weight: 600;
    color: #e2e8f0;
    line-height: 1.35;
    margin-bottom: 6px;
  }
  .subtext {
    font-size: 12px;
    color: #94a3b8;
    line-height: 1.4;
  }
  .pills {
    display: flex;
    gap: 6px;
    z-index: 1;
  }
  .pill {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #cbd5e1;
    font-size: 11px;
    font-family: monospace;
    padding: 5px 10px;
    border-radius: 6px;
  }
  .pill.active {
    border-color: rgba(16, 185, 129, 0.4);
    background: rgba(16, 185, 129, 0.1);
    color: #6ee7b7;
  }
</style>
</head>
<body>
  <div class="glow"></div>
  <div class="header">
    <div class="icon-box">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
      </svg>
    </div>
    <div class="title-group">
      <div class="brand">WireShed Interceptor</div>
      <div class="badge"><span style="width: 5px; height: 5px; border-radius: 50%; background: #34d399; display: inline-block;"></span> Active Bridge</div>
    </div>
  </div>
  <div class="center-content">
    <div class="headline">Bypass CORS & Private Network Access</div>
    <div class="subtext">Forward webhook streams from cloud to localhost with zero port-forwarding or native daemons.</div>
  </div>
  <div class="pills">
    <div class="pill active">CORS/PNA Bypass</div>
    <div class="pill">Localhost:3000</div>
    <div class="pill">Zero Config</div>
  </div>
</body>
</html>"""

# 2. promo-marquee-1400x560.html
promo_marquee_html = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1400px; height: 560px;
    background: #070a13;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    color: #f8fafc;
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 60px 80px;
  }
  .glow-left {
    position: absolute;
    width: 600px; height: 500px;
    top: -100px; left: -100px;
    background: radial-gradient(ellipse at center, rgba(16, 185, 129, 0.18), rgba(14, 165, 233, 0.05), transparent 70%);
    pointer-events: none;
  }
  .glow-right {
    position: absolute;
    width: 600px; height: 500px;
    bottom: -150px; right: -50px;
    background: radial-gradient(ellipse at center, rgba(14, 165, 233, 0.15), rgba(16, 185, 129, 0.05), transparent 70%);
    pointer-events: none;
  }
  .left-col {
    max-width: 640px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .brand-bar {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .brand-icon {
    width: 56px; height: 56px;
    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8px 24px rgba(16, 185, 129, 0.4);
  }
  .brand-title {
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: #ffffff;
  }
  .brand-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(16, 185, 129, 0.15);
    border: 1px solid rgba(16, 185, 129, 0.35);
    color: #34d399;
    font-size: 13px;
    font-weight: 600;
    padding: 4px 12px;
    border-radius: 999px;
  }
  .headline {
    font-size: 38px;
    font-weight: 800;
    line-height: 1.18;
    letter-spacing: -0.03em;
    color: #f8fafc;
  }
  .headline span {
    background: linear-gradient(135deg, #34d399 0%, #38bdf8 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .description {
    font-size: 18px;
    color: #94a3b8;
    line-height: 1.5;
  }
  .features-row {
    display: flex;
    gap: 12px;
    margin-top: 10px;
  }
  .feature-tag {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    padding: 8px 16px;
    border-radius: 10px;
    font-size: 14px;
    color: #e2e8f0;
  }
  .feature-tag svg {
    color: #34d399;
  }
  /* Right Side Architecture Card */
  .right-col {
    z-index: 1;
    width: 520px;
    background: rgba(15, 23, 42, 0.8);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 20px;
    padding: 28px;
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(12px);
  }
  .diagram-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding-bottom: 16px;
    margin-bottom: 20px;
  }
  .diagram-title {
    font-size: 15px;
    font-weight: 600;
    color: #cbd5e1;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .flow-step {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 12px;
    padding: 14px 18px;
    margin-bottom: 12px;
  }
  .flow-step.highlight {
    background: rgba(16, 185, 129, 0.08);
    border-color: rgba(16, 185, 129, 0.35);
  }
  .step-label {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 14px;
    font-weight: 600;
    color: #f1f5f9;
  }
  .step-sub {
    font-size: 12px;
    color: #64748b;
    font-family: monospace;
  }
  .status-pill {
    font-size: 12px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;
    background: rgba(16, 185, 129, 0.15);
    color: #34d399;
  }
</style>
</head>
<body>
  <div class="glow-left"></div>
  <div class="glow-right"></div>
  <div class="left-col">
    <div class="brand-bar">
      <div class="brand-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
        </svg>
      </div>
      <div class="brand-title">WireShed</div>
      <div class="brand-badge"><span style="width: 6px; height: 6px; border-radius: 50%; background: #34d399; display: inline-block;"></span> Chrome Extension</div>
    </div>
    <div class="headline">
      Webhooks straight to <span>localhost</span>.<br>Zero port-forwarding.
    </div>
    <div class="description">
      WireShed Interceptor overrides CORS and Private Network Access restrictions so your browser streams cloud webhooks directly into your local development server.
    </div>
    <div class="features-row">
      <div class="feature-tag">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>
        Zero Daemons
      </div>
      <div class="feature-tag">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>
        CORS / PNA Bypass
      </div>
      <div class="feature-tag">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>
        Instant Replay
      </div>
    </div>
  </div>
  <div class="right-col">
    <div class="diagram-header">
      <div class="diagram-title">
        <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block;"></span>
        Forwarding Pipeline
      </div>
      <div class="status-pill">● Bridge Live</div>
    </div>
    <div class="flow-step">
      <div class="step-label">
        <span>Stripe / GitHub Webhook</span>
      </div>
      <div class="step-sub">POST /h/pay-live</div>
    </div>
    <div class="flow-step">
      <div class="step-label">
        <span>WireShed Cloud Gateway</span>
      </div>
      <div class="step-sub">WebSocket Dispatch</div>
    </div>
    <div class="flow-step highlight">
      <div class="step-label">
        <span style="color: #34d399;">WireShed Chrome Extension</span>
      </div>
      <div class="status-pill">PNA Authorized</div>
    </div>
    <div class="flow-step">
      <div class="step-label">
        <span>Localhost Server</span>
      </div>
      <div class="step-sub" style="color: #38bdf8;">http://localhost:3000 (200 OK)</div>
    </div>
  </div>
</body>
</html>"""

# 3. screenshot-1-ingest-forward.html (1280x800)
screenshot_1_html = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 800px;
    background: #070a13;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    color: #f8fafc;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  /* Top App Bar */
  .topbar {
    height: 60px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;
    background: #0a0e1a;
  }
  .brand-group {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand-icon {
    width: 32px; height: 32px;
    background: #10b981;
    border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
  }
  .brand-name {
    font-size: 18px; font-weight: 700; color: #fff;
  }
  .endpoint-pill {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    padding: 4px 12px;
    border-radius: 6px;
    font-family: monospace;
    font-size: 13px;
    color: #38bdf8;
  }
  .status-badge {
    display: flex; align-items: center; gap: 8px;
    font-size: 13px; font-weight: 600; color: #34d399;
    background: rgba(16, 185, 129, 0.12);
    padding: 6px 14px; border-radius: 20px;
  }
  /* Main Split View */
  .main-content {
    flex: 1;
    display: grid;
    grid-template-columns: 340px 1fr;
    background: #070a13;
  }
  /* Sidebar */
  .sidebar {
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    background: #080d1a;
  }
  .section-label {
    font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 700; margin-bottom: 8px;
  }
  .input-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 12px;
  }
  .input-card .val {
    font-family: monospace; font-size: 12px; color: #cbd5e1; word-break: break-all;
  }
  .toggle-box {
    display: flex; align-items: center; justify-content: space-between;
    background: rgba(16, 185, 129, 0.08);
    border: 1px solid rgba(16, 185, 129, 0.3);
    border-radius: 8px;
    padding: 12px;
  }
  .toggle-text { font-size: 13px; font-weight: 600; color: #34d399; }
  .toggle-btn {
    width: 44px; height: 24px; background: #10b981; border-radius: 12px; position: relative;
  }
  .toggle-knob {
    width: 20px; height: 20px; background: #fff; border-radius: 50%; position: absolute; right: 2px; top: 2px;
  }
  /* Table View */
  .table-panel {
    padding: 24px;
    display: flex;
    flex-direction: column;
  }
  .table-header {
    display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;
  }
  .table-title { font-size: 18px; font-weight: 700; color: #fff; }
  .table-count { font-size: 13px; color: #94a3b8; }
  .events-table {
    width: 100%; border-collapse: collapse; font-size: 13px;
  }
  .events-table th {
    text-align: left; padding: 12px 16px; color: #64748b; font-size: 11px; text-transform: uppercase; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .events-table td {
    padding: 14px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.04); color: #cbd5e1;
  }
  .events-table tr:hover {
    background: rgba(255, 255, 255, 0.02);
  }
  .status-tag {
    display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;
  }
  .status-200 { background: rgba(16, 185, 129, 0.15); color: #34d399; }
  .status-202 { background: rgba(56, 189, 248, 0.15); color: #38bdf8; }
  .event-name { font-family: monospace; font-weight: 600; color: #f1f5f9; }
  .event-id { font-family: monospace; font-size: 11px; color: #64748b; }
</style>
</head>
<body>
  <div class="topbar">
    <div class="brand-group">
      <div class="brand-icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
      </div>
      <div class="brand-name">WireShed Dashboard</div>
      <div class="endpoint-pill">slug: stripe-checkout-prod</div>
    </div>
    <div class="status-badge">
      <span style="width: 8px; height: 8px; border-radius: 50%; background: #34d399;"></span>
      Browser Bridge: Connected
    </div>
  </div>
  <div class="main-content">
    <div class="sidebar">
      <div>
        <div class="section-label">Public Ingest URL</div>
        <div class="input-card">
          <div class="val">https://wireshed.dev/h/stripe-checkout-prod</div>
        </div>
      </div>
      <div>
        <div class="section-label">Forward Target</div>
        <div class="input-card">
          <div class="val" style="color: #38bdf8;">http://localhost:3000/api/webhooks</div>
        </div>
      </div>
      <div>
        <div class="section-label">Interceptor Relay</div>
        <div class="toggle-box">
          <div class="toggle-text">Forwarding Active</div>
          <div class="toggle-btn"><div class="toggle-knob"></div></div>
        </div>
      </div>
      <div>
        <div class="section-label">Relay Mode</div>
        <div style="font-size: 12px; color: #94a3b8; line-height: 1.5;">
          Direct fetch from browser via Chrome Extension. Private Network Access (PNA) bypass engaged.
        </div>
      </div>
    </div>
    <div class="table-panel">
      <div class="table-header">
        <div class="table-title">Live Captured Webhook Events</div>
        <div class="table-count">Streaming in real-time</div>
      </div>
      <table class="events-table">
        <thead>
          <tr>
            <th>Status</th>
            <th>Event Name</th>
            <th>Method & Target</th>
            <th>Duration</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><span class="status-tag status-200">200 OK</span></td>
            <td>
              <div class="event-name">payment_intent.succeeded</div>
              <div class="event-id">evt_3N8c1K4F2L8x9Q01</div>
            </td>
            <td><code>POST localhost:3000/api/webhooks</code></td>
            <td>18 ms</td>
            <td>Just now</td>
          </tr>
          <tr>
            <td><span class="status-tag status-200">200 OK</span></td>
            <td>
              <div class="event-name">customer.subscription.created</div>
              <div class="event-id">evt_3N8c1K4F2L8x9Q02</div>
            </td>
            <td><code>POST localhost:3000/api/webhooks</code></td>
            <td>24 ms</td>
            <td>12s ago</td>
          </tr>
          <tr>
            <td><span class="status-tag status-200">200 OK</span></td>
            <td>
              <div class="event-name">checkout.session.completed</div>
              <div class="event-id">evt_3N8c1K4F2L8x9Q03</div>
            </td>
            <td><code>POST localhost:3000/api/webhooks</code></td>
            <td>15 ms</td>
            <td>45s ago</td>
          </tr>
          <tr>
            <td><span class="status-tag status-202">202 ACCEPTED</span></td>
            <td>
              <div class="event-name">invoice.paid</div>
              <div class="event-id">evt_3N8c1K4F2L8x9Q04</div>
            </td>
            <td><code>POST localhost:3000/api/webhooks</code></td>
            <td>31 ms</td>
            <td>2m ago</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>"""

# 4. screenshot-2-interceptor-popup.html (1280x800)
screenshot_2_html = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 800px;
    background: #030712;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    color: #f8fafc;
    overflow: hidden;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .bg-mockup {
    position: absolute;
    top: 40px; left: 40px; right: 40px; bottom: 40px;
    background: #0a0f1d;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    opacity: 0.35;
    filter: blur(2px);
    display: flex; flex-direction: column;
  }
  .mockup-bar {
    height: 44px; background: #070a13; border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    display: flex; align-items: center; padding: 0 16px; gap: 8px;
  }
  .dot { width: 10px; height: 10px; border-radius: 50%; }
  /* Foreground Extension Popup */
  .popup-card {
    z-index: 10;
    width: 520px;
    background: #070a13;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 16px;
    box-shadow: 0 25px 60px rgba(0, 0, 0, 0.8), 0 0 40px rgba(16, 185, 129, 0.15);
    overflow: hidden;
  }
  .popup-header {
    padding: 16px 20px;
    background: #0b1120;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex; justify-content: space-between; align-items: center;
  }
  .p-brand {
    display: flex; align-items: center; gap: 10px;
  }
  .p-icon {
    width: 28px; height: 28px; background: #10b981; border-radius: 6px; display: flex; align-items: center; justify-content: center;
  }
  .p-title { font-size: 15px; font-weight: 700; color: #fff; }
  .p-version { font-size: 11px; color: #64748b; font-family: monospace; }
  .popup-body {
    padding: 20px;
    display: flex; flex-direction: column; gap: 16px;
  }
  .status-box {
    background: rgba(16, 185, 129, 0.08);
    border: 1px solid rgba(16, 185, 129, 0.3);
    border-radius: 10px;
    padding: 14px;
    display: flex; justify-content: space-between; align-items: center;
  }
  .status-title { font-size: 14px; font-weight: 600; color: #34d399; }
  .status-desc { font-size: 12px; color: #94a3b8; margin-top: 2px; }
  .pill-green {
    font-size: 11px; font-weight: 700; background: #10b981; color: #042f2e; padding: 4px 10px; border-radius: 999px;
  }
  .info-group {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 10px;
    padding: 14px;
  }
  .info-row {
    display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 12px;
  }
  .info-row:last-child { margin-bottom: 0; }
  .info-label { color: #64748b; }
  .info-val { font-family: monospace; color: #cbd5e1; }
  .log-title {
    font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 8px;
  }
  .log-item {
    display: flex; justify-content: space-between; align-items: center;
    background: rgba(255, 255, 255, 0.02);
    border: 1px solid rgba(255, 255, 255, 0.04);
    padding: 10px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 6px;
  }
</style>
</head>
<body>
  <div class="bg-mockup">
    <div class="mockup-bar">
      <div class="dot" style="background: #ef4444;"></div>
      <div class="dot" style="background: #f59e0b;"></div>
      <div class="dot" style="background: #10b981;"></div>
    </div>
  </div>
  <div class="popup-card">
    <div class="popup-header">
      <div class="p-brand">
        <div class="p-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
        </div>
        <div>
          <div class="p-title">WireShed Interceptor</div>
          <div class="p-version">v1.1.0 • MV3 Declarative Rules</div>
        </div>
      </div>
      <div class="pill-green">ACTIVE</div>
    </div>
    <div class="popup-body">
      <div class="status-box">
        <div>
          <div class="status-title">CORS & PNA Bypass Enabled</div>
          <div class="status-desc">Localhost requests automatically authorized</div>
        </div>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
      </div>
      <div class="info-group">
        <div class="info-row">
          <span class="info-label">Matched Origins:</span>
          <span class="info-val">http://localhost/*, http://127.0.0.1/*</span>
        </div>
        <div class="info-row">
          <span class="info-label">Headers Injected:</span>
          <span class="info-val">Access-Control-Allow-Private-Network</span>
        </div>
        <div class="info-row">
          <span class="info-label">Forward Mode:</span>
          <span class="info-val" style="color: #38bdf8;">Browser Service Worker Fetch</span>
        </div>
      </div>
      <div>
        <div class="log-title">Recent Intercepted Deliveries</div>
        <div class="log-item">
          <div><b style="color: #34d399;">200 OK</b> • <code>localhost:3000/webhook</code></div>
          <div style="color: #64748b; font-family: monospace;">18ms ago</div>
        </div>
        <div class="log-item">
          <div><b style="color: #34d399;">200 OK</b> • <code>localhost:3000/webhook</code></div>
          <div style="color: #64748b; font-family: monospace;">45s ago</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>"""

# 5. screenshot-3-inspect-replay.html (1280x800)
screenshot_3_html = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 800px;
    background: #070a13;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    color: #f8fafc;
    overflow: hidden;
    display: flex; flex-direction: column;
  }
  .topbar {
    height: 60px;
    background: #0a0e1a;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex; align-items: center; justify-content: space-between; padding: 0 24px;
  }
  .detail-grid {
    flex: 1;
    display: grid;
    grid-template-columns: 360px 1fr;
    background: #070a13;
  }
  .events-sidebar {
    background: #080d1a;
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    padding: 16px;
    overflow-y: auto;
  }
  .event-card {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 10px;
    cursor: pointer;
  }
  .event-card.selected {
    background: rgba(16, 185, 129, 0.08);
    border-color: rgba(16, 185, 129, 0.4);
  }
  .payload-view {
    padding: 24px;
    display: flex; flex-direction: column; gap: 20px;
    overflow-y: auto;
  }
  .inspect-header {
    display: flex; justify-content: space-between; align-items: center;
  }
  .evt-title { font-size: 20px; font-weight: 700; color: #fff; }
  .btn-replay {
    display: flex; align-items: center; gap: 8px;
    background: #10b981; color: #042f2e; font-weight: 700; font-size: 13px;
    padding: 10px 18px; border-radius: 8px; border: none; cursor: pointer;
    box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
  }
  .code-block {
    background: #040711;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 18px;
    font-family: monospace;
    font-size: 13px;
    color: #e2e8f0;
    line-height: 1.5;
  }
  .json-key { color: #38bdf8; }
  .json-str { color: #34d399; }
  .json-num { color: #f59e0b; }
</style>
</head>
<body>
  <div class="topbar">
    <div style="font-weight: 700; font-size: 16px; color: #fff;">WireShed • Event Inspection & Replay Engine</div>
    <div style="font-size: 13px; color: #94a3b8;">Event ID: evt_3N4x7kLkdIwq1Sj01</div>
  </div>
  <div class="detail-grid">
    <div class="events-sidebar">
      <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 12px;">Event Stream</div>
      <div class="event-card selected">
        <div style="font-size: 11px; color: #34d399; font-weight: 700;">● FORWARDED (200 OK)</div>
        <div style="font-weight: 600; font-size: 13px; color: #fff; margin: 4px 0;">payment_intent.succeeded</div>
        <div style="font-size: 11px; color: #64748b; font-family: monospace;">12:45:02 • 18ms</div>
      </div>
      <div class="event-card">
        <div style="font-size: 11px; color: #38bdf8; font-weight: 700;">● FORWARDED (200 OK)</div>
        <div style="font-weight: 600; font-size: 13px; color: #fff; margin: 4px 0;">customer.created</div>
        <div style="font-size: 11px; color: #64748b; font-family: monospace;">12:44:18 • 15ms</div>
      </div>
      <div class="event-card">
        <div style="font-size: 11px; color: #f43f5e; font-weight: 700;">● FAILED (500)</div>
        <div style="font-weight: 600; font-size: 13px; color: #fff; margin: 4px 0;">invoice.payment_failed</div>
        <div style="font-size: 11px; color: #64748b; font-family: monospace;">12:43:55 • 42ms</div>
      </div>
    </div>
    <div class="payload-view">
      <div class="inspect-header">
        <div>
          <div class="evt-title">payment_intent.succeeded</div>
          <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;">Delivered to: <code>http://localhost:3000/api/webhooks</code></div>
        </div>
        <button class="btn-replay">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          Replay to Localhost
        </button>
      </div>
      <div class="code-block">
{<br>
&nbsp;&nbsp;<span class="json-key">"id"</span>: <span class="json-str">"evt_3N4x7kLkdIwq1Sj01"</span>,<br>
&nbsp;&nbsp;<span class="json-key">"object"</span>: <span class="json-str">"event"</span>,<br>
&nbsp;&nbsp;<span class="json-key">"api_version"</span>: <span class="json-str">"2026-08-01"</span>,<br>
&nbsp;&nbsp;<span class="json-key">"created"</span>: <span class="json-num">1793616302</span>,<br>
&nbsp;&nbsp;<span class="json-key">"type"</span>: <span class="json-str">"payment_intent.succeeded"</span>,<br>
&nbsp;&nbsp;<span class="json-key">"data"</span>: {<br>
&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"object"</span>: {<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"id"</span>: <span class="json-str">"pi_3N4x7kLkdIwq1Sj01zX9AbCd"</span>,<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"amount"</span>: <span class="json-num">4900</span>,<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"currency"</span>: <span class="json-str">"usd"</span>,<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"status"</span>: <span class="json-str">"succeeded"</span>,<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="json-key">"customer"</span>: <span class="json-str">"cus_O1k2m3n4p5"</span><br>
&nbsp;&nbsp;&nbsp;&nbsp;}<br>
&nbsp;&nbsp;}<br>
}
      </div>
    </div>
  </div>
</body>
</html>"""

files = [
    ("promo-small-440x280.html", promo_small_html, 440, 280, "promo-small-440x280.png"),
    ("promo-marquee-1400x560.html", promo_marquee_html, 1400, 560, "promo-marquee-1400x560.png"),
    ("screenshot-1-ingest-forward.html", screenshot_1_html, 1280, 800, "screenshot-1-ingest-forward.png"),
    ("screenshot-2-interceptor-popup.html", screenshot_2_html, 1280, 800, "screenshot-2-interceptor-popup.png"),
    ("screenshot-3-inspect-replay.html", screenshot_3_html, 1280, 800, "screenshot-3-inspect-replay.png"),
]

for html_name, content, w, h, out_png in files:
    html_path = os.path.join(TMP_DIR, html_name)
    out_path = os.path.join(OUTPUT_DIR, out_png)
    with open(html_path, "w") as f:
        f.write(content)

    cmd = [
        CHROME_BIN,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        f"--user-data-dir={USER_DATA}",
        f"--screenshot={out_path}",
        f"--window-size={w},{h}",
        "--hide-scrollbars",
        f"file://{html_path}"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if os.path.exists(out_path):
        size = os.path.getsize(out_path)
        print(f"Generated {out_png}: {w}x{h} ({size} bytes)")
    else:
        print(f"FAILED {out_png}: {res.stderr}")

print("Asset generation complete!")
