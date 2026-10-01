# Deploy

WireShed is a single-node Go API + React dashboard + PostgreSQL. Target footprint: about **1 vCPU / 512 MB RAM / 0.5 GB disk**.

## Recommended: one VPS + Docker Compose

Run backend, frontend (static behind a reverse proxy), and Postgres on one small VM.

**Provider examples:** Hetzner Cloud, DigitalOcean Droplet, Linode/Akamai, Vultr. Optional: Coolify or CapRover on that VPS if you want a deploy UI.

1. Install Docker and Docker Compose on the VM.
2. Clone the repo; copy `.env.example` → `.env` and set secrets (see [Environment](#environment)).
3. Build and start:

```bash
docker compose up -d --build
```

4. Put **Caddy** or **nginx** in front with TLS. Proxy:
   - `/v1`, `/h`, `/healthz` → Go server (`:8080`)
   - `/` → Vite production build (`web/dist`) **or** serve the dashboard from the same origin via your compose `web` service

Same origin keeps the browser WebSocket bridge and `WEB_ORIGIN` simple.

Point load-balancer / orchestrator probes at `GET /healthz` (returns `200 ok` when Postgres is reachable; `503` when not).

## Split hosting (optional)

| Layer | Default | Other options |
| --- | --- | --- |
| Database | Compose Postgres 16 | Neon, Supabase (Postgres), Railway/Render/DigitalOcean managed Postgres, Fly Postgres |
| Backend | Same VPS / Compose `server` | Fly.io, Railway, Render (prefer always-on; avoid pure serverless for WebSockets) |
| Frontend | Reverse-proxied static build on the API host | Cloudflare Pages, Netlify, Vercel — set `WEB_ORIGIN` to the FE origin and `PUBLIC_BASE_URL` to the API; CORS + cross-origin WS are harder |

WireShed is **single-node** (no Redis/broker, no multi-instance fan-out). Kubernetes is usually overkill for the target size.

## Environment

Required:

| Variable | Purpose |
| --- | --- |
| `ADMIN_API_KEY` | Dashboard / admin API auth (`X-Admin-Key`) |
| Database | See below |

Database — **either** a full URL **or** discrete parts (`DATABASE_URL` wins if set):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `postgres://user:pass@host:5432/dbname?sslmode=…` |
| `DB_HOST` | Host (required if no URL) |
| `DB_PORT` | Port (default `5432`) |
| `DB_USER` | User (required if no URL) |
| `DB_PASSWORD` | Password |
| `DB_NAME` | Database name (required if no URL) |
| `DB_SSLMODE` | e.g. `disable` / `require` (default `disable`) |

Also set:

| Variable | Purpose |
| --- | --- |
| `HTTP_ADDR` | Listen address (default `:8080`) |
| `WEB_ORIGIN` | Allowed browser origin for CORS / WS (e.g. `https://hooks.example.com`) |
| `PUBLIC_BASE_URL` | Public base used in endpoint URLs (e.g. `https://hooks.example.com`) |
| `MAX_BODY_BYTES` | Optional ingest body cap |
| `PG_MAX_CONNS` | Optional pool size |

## Browser bridge

Local forwarding uses the open dashboard tab (`fetch` to `forward_to`). Configure CORS and Private Network Access on the local API for the WireShed origin. See the dashboard CORS tip when forwarding is enabled.

## Capacity reminders

- Event body max default: 5 MiB
- Event retention: 72 hours (hourly prune)
- Auto forward attempts: 2 (then use Replay)
