# WireShed Interceptor Extension

Chrome / Edge / Brave extension that enables the WireShed Web App to bypass browser CORS limitations and Chrome Private Network Access (PNA) restrictions when forwarding webhooks to localhost and local private networks.

## Features

- **CORS Bypass:** Executes requests directly from the extension's background service worker using `host_permissions: ["<all_urls>"]`.
- **Private Network Access (PNA) Bypass:** Eliminates Chrome blocks when calling `http://127.0.0.1` or `http://localhost`.
- **Zero-Friction Integration:** Automatically detected by the WireShed web dashboard via DOM bridge.

## Installation (Developer Mode)

1. Open your browser and navigate to:
   - **Chrome / Brave:** `chrome://extensions`
   - **Edge:** `edge://extensions`
2. Toggle **Developer mode** on (top-right corner).
3. Click **Load unpacked**.
4. Select the `extension/` folder located inside the WireShed repository:
   ```
   /Users/jayradadiya/company/personal/WireShed/extension
   ```
5. The **WireShed Interceptor** extension is now installed!
6. Refresh or open your WireShed Web Dashboard (`http://localhost:5173` or production dashboard).

When webhooks arrive, WireShed will automatically route forward dispatches through the extension with zero CORS failures.
