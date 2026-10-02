# WireShed

Self-hostable webhook ingest, inspect, and localhost forward via a browser bridge.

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
