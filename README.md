# WireShed

Self-hostable webhook ingest, inspect, and localhost forward via a browser bridge.

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-WireShed_Interceptor-10b981?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome)

## Browser Extension (WireShed Interceptor)

To stream webhooks from your browser directly to `localhost` without CORS or Private Network Access restrictions:
- **[Install WireShed Interceptor on Chrome Web Store](https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome)** (1-click install)

## Quickstart

```bash
cp .env.example .env
docker compose up -d postgres
make run-server
```

In another terminal:

```bash
cd web && npm install && npm run dev
```

1. Open the dashboard (Vite URL).
2. Create an endpoint (name required; `forward_to` optional for inspect-only).
3. Enable local forwarding (configure CORS/PNA on your local API).
4. Send a webhook: `curl -X POST http://localhost:8080/h/<slug> -H 'content-type: application/json' -d '{"hello":1}'`

## Docs

See [docs/README.md](docs/README.md) for architecture, protocols, and deploy.

Dashboard (core + advanced org / DLQ / admin): [docs/dashboard.md](docs/dashboard.md).

Production self-host: [docs/deploy.md](docs/deploy.md).

## Stack

- Go server (`cmd/server`) + PostgreSQL 16
- React 19 dashboard (`web/`)
- Browser WebSocket bridge (CLI tunnel is Phase 2)
