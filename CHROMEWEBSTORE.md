# Chrome Web Store Listing — WireShed Interceptor

> Generated: 2026-11-02
> Published: 2026-11-03
> Extension Version: 1.2.0
> Extension ID: `ihhganipdaackglgkaginoefenfllome`
> Store URL: https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome
> Manifest Version: 3

---

## 1. Store Listing Metadata

### Extension Name [REQUIRED]
*(Max 75 characters)*
```text
WireShed Interceptor — Webhook Localhost Forwarder
```
*(Character count: 49 / 75)*

---

### Short Description [REQUIRED]
*(Max 132 characters — shown in search results and category tiles)*
```text
Bypasses browser CORS and Private Network Access limitations to stream cloud webhooks directly into your local development server.
```
*(Character count: 131 / 132)*

---

### Category [REQUIRED]
```text
Developer Tools
```

---

### Single Purpose Statement [REQUIRED]
*(One clear, narrow sentence)*
```text
Authorizes and forwards webhook payloads from the WireShed dashboard directly to local development servers on localhost without CORS or Private Network Access restrictions.
```

---

### Detailed Description [REQUIRED]
*(Max 16,000 characters. Note: Chrome Web Store does not support Markdown formatting; use plain text with line breaks and unicode bullets)*

```text
WireShed Interceptor connects your WireShed dashboard directly to your local development environment, letting you capture, inspect, and debug incoming cloud webhooks on localhost with zero port-forwarding.

Modern browsers enforce strict Cross-Origin Resource Sharing (CORS) and Private Network Access (PNA) security policies that block web dashboards from sending HTTP requests directly to private IP addresses like http://localhost or http://127.0.0.1. WireShed Interceptor runs transparently in the background to authorize these local requests, allowing your browser to act as a secure, high-speed webhook bridge.

KEY FEATURES

• Zero Port-Forwarding: No need to open firewall ports, set up complex SSH tunnels, or install native terminal daemons.
• Automatic CORS & PNA Handling: Modifies preflight and access-control headers on the fly so webhook POST requests reach your local server seamlessly.
• Real-Time Webhook Forwarding: Delivers payloads from Stripe, Shopify, GitHub, Twilio, and custom providers to localhost within milliseconds.
• Live Request Inspection: View incoming requests, HTTP status codes, latency timings, and delivery logs directly from the extension popup.
• 1-Click Payload Replay: Re-send historical webhook events to your local API with original headers and exact raw bytes.

HOW TO USE

1. Open your WireShed dashboard in Chrome.
2. Create or select an endpoint and configure your local forward target (for example: http://localhost:3000/api/webhooks).
3. Ensure the WireShed Interceptor extension is installed and active.
4. Trigger a webhook from your external provider (or send a test payload via curl).
5. Watch the webhook arrive in real time on your local server.

PERMISSIONS & PRIVACY

WireShed Interceptor is built by developers, for developers:
• No Tracking or Telemetry: We do not collect personal data, browsing history, or analytics.
• 100% Local Execution: Webhook payloads stream directly between your WireShed instance and your local server.
• Open Source: Auditable code hosted publicly on GitHub.

SUPPORT & SOURCE CODE

• Web Dashboard: https://wireshed.jayradadiya.workers.dev/
• GitHub Repository: https://github.com/jayradadiya/WireShed
• Issues & Support: https://github.com/jayradadiya/WireShed/issues
```

---

## 2. Graphic Assets Summary

All assets have been rendered to exact Chrome Web Store pixel dimensions in [`store-assets/`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/):

| Asset | Required Dimensions | File Path | Status |
| :--- | :--- | :--- | :--- |
| **Store Icon** | 128×128 PNG | [`store-assets/store-icon-128.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/store-icon-128.png) | ✅ Ready |
| **Small Promo Tile** | 440×280 PNG | [`store-assets/promo-small-440x280.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/promo-small-440x280.png) | ✅ Ready |
| **Marquee Promo Tile** | 1400×560 PNG | [`store-assets/promo-marquee-1400x560.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/promo-marquee-1400x560.png) | ✅ Ready |
| **Screenshot 1** | 1280×800 PNG | [`store-assets/screenshot-1-ingest-forward.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/screenshot-1-ingest-forward.png) | ✅ Ready |
| **Screenshot 2** | 1280×800 PNG | [`store-assets/screenshot-2-interceptor-popup.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/screenshot-2-interceptor-popup.png) | ✅ Ready |
| **Screenshot 3** | 1280×800 PNG | [`store-assets/screenshot-3-inspect-replay.png`](file:///Users/jayradadiya/company/personal/WireShed/store-assets/screenshot-3-inspect-replay.png) | ✅ Ready |

---

## 3. Permissions Justifications (Copy-Paste for CWS Form)

Chrome Web Store reviewers manually inspect every permission. Paste these exact justifications into the Developer Dashboard:

### `declarativeNetRequest`
> **Justification:**
> The extension injects response headers (`Access-Control-Allow-Origin: *` and `Access-Control-Allow-Private-Network: true`) specifically for requests directed to local developer servers (`localhost`, `127.0.0.1`, and private subnets). This allows the WireShed web dashboard to forward incoming webhook payloads to local developer APIs without being blocked by Chrome's CORS and Private Network Access (PNA) security preflights.

### `storage` and `unlimitedStorage`
> **Justification:**
> Used to persist user configuration, endpoint tokens, and recent webhook delivery history logs in `chrome.storage.local`. The extension provides an inspection log of recently forwarded events inside the extension popup, which requires local storage without quota eviction during heavy webhook debugging sessions.

### `host_permissions` (`localhost`, `127.0.0.1`, `wireshed.jayradadiya.workers.dev`)
> **Justification:**
> Host permissions are strictly scoped to local developer loopback addresses (`http://localhost/*`, `https://localhost/*`, `http://127.0.0.1/*`, `https://127.0.0.1/*`) and the deployed WireShed web dashboard domain (`https://wireshed.jayradadiya.workers.dev/*`). This allows the background service worker to forward incoming webhooks to the developer's local API and communicate with the WireShed web dashboard interface without requesting broad access to general web browsing traffic.

---

## 4. Privacy & Data Use Disclosures

Answer the CWS privacy questions as follows:

| Question | Answer | Notes |
| :--- | :--- | :--- |
| **Do you collect personal data?** | **No** | Zero PII or telemetry collected. |
| **Personally Identifiable Information** | Not Collected | No names, emails, or IDs collected. |
| **Health / Financial Information** | Not Collected | No financial data processed. |
| **Authentication Information** | Not Collected | Auth tokens remain in local storage only. |
| **Personal Communications** | Not Collected | No emails or messages accessed. |
| **Location / Web History** | Not Collected | Browsing history is never tracked. |
| **User Activity** | Not Collected | Clicks and navigation are not monitored. |
| **Website Content** | Not Collected | Content scripts only listen for forward bridge messages. |

### Data Certification Checkboxes:
- [x] I certify that user data is NOT sold to third parties.
- [x] I certify that user data is NOT used or transferred for purposes unrelated to the item's core functionality.
- [x] I certify that user data is NOT used or transferred to determine creditworthiness or for lending purposes.

---

## 5. Reviewer Guidance & Testing Instructions

Provide this note to the Google Reviewer under the **"Notes for Reviewers"** tab:

```text
TESTING INSTRUCTIONS:
1. Start a local HTTP server on port 3000 to simulate a developer API:
   python3 -m http.server 3000

2. Open the WireShed Dashboard (or test page) with local forwarding enabled pointing to http://localhost:3000.

3. Click the WireShed Interceptor extension icon in the toolbar. Notice the status indicator shows "ACTIVE" with CORS & PNA bypass enabled.

4. Send a test webhook request to the dashboard. The dashboard issues a fetch() to http://localhost:3000. 

5. Without the extension, Chrome blocks this request under Private Network Access (PNA). With the extension active, declarativeNetRequest rules append required PNA headers, allowing the local POST to succeed.

6. The extension popup logs the intercepted request and HTTP response status.
```

