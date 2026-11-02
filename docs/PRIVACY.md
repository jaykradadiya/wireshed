# Privacy Policy — WireShed Interceptor

*Last updated: November 2, 2026*

WireShed Interceptor ("we", "our", or "the extension") is a developer tool designed to facilitate local webhook debugging by bridging cloud webhook streams directly to your local development server (`localhost`).

We believe developers deserve complete transparency and zero tracking.

---

## 1. Zero Data Collection & Zero Telemetry

- **No Personal Data Collected:** WireShed Interceptor does not collect, log, track, or transmit any personally identifiable information (PII), browsing history, keystrokes, form entries, or search queries.
- **No Third-Party Analytics:** We do not include Google Analytics, Mixpanel, Sentry, or any third-party telemetry libraries in the extension.
- **No Advertising or Monetization of User Data:** We do not sell, rent, monetize, or share your data with advertisers, data brokers, or any third parties.

---

## 2. Webhook Payloads & Local Storage

- **Local Processing Only:** When you enable local forwarding in the WireShed dashboard, webhook payloads received via your secure WebSocket connection are forwarded directly to your specified local endpoint (e.g., `http://localhost:3000`).
- **Storage:** Forwarding preferences, connection tokens, and recent local delivery logs are stored locally in your browser using `chrome.storage.local`. This data never leaves your device unless explicitly transmitted to your self-hosted or managed WireShed server.
- **User Control:** You can clear all cached events and stored tokens at any time through the extension popup or by clearing browser extension data.

---

## 3. Chrome Permissions & Why They Are Needed

To forward webhooks to local APIs without browser security blocks, the extension requests:

1. **`declarativeNetRequest`**: Used strictly to append standard CORS (`Access-Control-Allow-Origin: *`) and Private Network Access (`Access-Control-Allow-Private-Network: true`) headers on requests originating from the WireShed dashboard to your local server. It does not monitor or alter general browsing traffic.
2. **`storage` & `unlimitedStorage`**: Used to persist local event history logs and endpoint tokens across browser sessions on your local machine.
3. **`host_permissions` (`<all_urls>`)**: Developers run local APIs on custom ports (`localhost:3000`, `localhost:8080`, `127.0.0.1:5000`), private local subnets (`192.168.*.*`, `10.*.*.*`), or custom dev domains (`*.test`, `*.local`). Broad host permission is required so the extension can forward webhook requests to any developer-configured local or intranet URL.

---

## 4. Third-Party Services

The extension does not communicate with any external third-party services. All network activity is strictly between your browser, your designated WireShed instance, and your local destination server.

---

## 5. Security & Disclosure

WireShed is open source. All extension background workers, declarative rules, and content scripts are publicly auditable in our GitHub repository:
`https://github.com/jayradadiya/WireShed`

---

## 6. Contact & Support

If you have questions, feedback, or concerns regarding this privacy policy:
- **Repository:** https://github.com/jayradadiya/WireShed/issues
- **Dashboard:** https://wireshed.jayradadiya.workers.dev/

