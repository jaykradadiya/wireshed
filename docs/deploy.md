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

### Backend (Go server)

Required:

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Signs login tokens (`openssl rand -hex 32`); changing it logs everyone out |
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
| `WEB_ORIGIN` | Allowed browser origin(s) for CORS / WS — comma-separated OK (e.g. `http://localhost:5173,https://wireshed.jayradadiya.workers.dev`). Must include the dashboard origin users open |
| `PUBLIC_BASE_URL` | Public base used in endpoint URLs shown in the UI (e.g. `https://hooks.example.com`) |
| `MAX_BODY_BYTES` | Optional ingest body cap |
| `PG_MAX_CONNS` | Optional pool size |
| `MIGRATIONS_DIR` | Optional path to SQL migrations (Docker image sets `/app/migrations`) |

### Frontend (React dashboard)

The production build (`web/dist`) uses **same-origin relative URLs** (`/v1`, `/h`, `/healthz`, `/v1/bridge`) by default. Optional build-time env:

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Absolute API origin for split hosting (e.g. `https://api.example.com`). Omit trailing slash. Empty/unset = same-origin relative paths. |

| Concern | How it is configured |
| --- | --- |
| API / WebSocket base | Relative to the page origin, or `VITE_API_BASE_URL` when set |
| Admin key | Entered in Settings; stored in **browser `localStorage`** as `wireshed_admin_key` (not an FE env file) |
| CORS / WS allowlist | Server `WEB_ORIGIN` must equal the URL users open for the dashboard |
| Public webhook links | Server `PUBLIC_BASE_URL` (shown in the UI after create/list) |

**Local development**

```bash
cd web && npm install && npm run dev
```

Vite listens on `http://localhost:5173` and proxies `/v1`, `/h`, `/healthz` to `:8080`. Set on the **server**:

```env
WEB_ORIGIN=http://localhost:5173,https://wireshed.jayradadiya.workers.dev
PUBLIC_BASE_URL=http://localhost:8080
JWT_SECRET=dev-jwt-secret
```

**Production (same origin)**

```env
WEB_ORIGIN=https://hooks.example.com
PUBLIC_BASE_URL=https://hooks.example.com
JWT_SECRET=<strong-secret>
```

Build the UI with `cd web && npm ci && npm run build`, then serve `web/dist` behind Caddy/nginx on that host.

**Split FE host** — if the dashboard is on another domain (e.g. Cloudflare Workers), build with `VITE_API_BASE_URL` pointing at the API origin, set server `WEB_ORIGIN` to the FE origin, and set `PUBLIC_BASE_URL` to the API public URL. Browsers must be able to reach the API for REST + WebSocket (CORS).

```bash
cd web && VITE_API_BASE_URL=https://api.example.com npm run build
```

**Cloudflare Workers (frontend)** — assets-only Worker (`web/wrangler.jsonc`, Worker name `wireshed`) serves the Vite SPA from `web/dist`. Deploy with:

```bash
cd web && npm ci && VITE_API_BASE_URL=https://api.example.com npm run deploy
```

Attach a custom domain in the Cloudflare dashboard. Set server `WEB_ORIGIN` to the Workers origin. Web Analytics uses the beacon in `web/index.html`.

### Database (Compose / managed)

Compose Postgres example (already in `docker-compose.yml`):

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER` | DB role |
| `POSTGRES_PASSWORD` | DB password |
| `POSTGRES_DB` | Database name |

Point the server at it with `DATABASE_URL` or `DB_*` parts (host `postgres` on the Compose network).

## Browser bridge

Local forwarding uses the open dashboard tab (`fetch` to `forward_to`). Configure CORS and Private Network Access on the local API for the WireShed origin. See the dashboard CORS tip when forwarding is enabled.

## Capacity reminders

- Event body max default: 5 MiB
- Event retention: 72 hours (hourly prune)
- Auto forward attempts: 2 (then use Replay)
