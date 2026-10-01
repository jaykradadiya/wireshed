# Architecture

WireShed is a single Go monolith (`cmd/server`) plus a React dashboard (`web/`).

## Packages

| Package | Responsibility |
| --- | --- |
| `cmd/server` | DI wiring, listen, graceful shutdown |
| `internal/config` | Environment config |
| `internal/database` | `pgxpool` + embedded migrations |
| `internal/auth` | User domain, bcrypt password hashing, HS256 JWT tokens, impersonation |
| `internal/system` | Dynamic runtime configuration (`system_configs` table) |
| `internal/metrics` | System observability (Postgres DB size, table counts, Go runtime memory) |
| `internal/endpoint` | Endpoint domain + store + scoping (device/user/visibility) |
| `internal/event` | Event/attempt domain + store + status transitions + emergency deletion |
| `internal/bridge` | WebSocket hub (`Dispatcher`) |
| `internal/api` | HTTP adapters, CORS, auth middleware, Super Admin governance |
| `internal/retention` | Hourly dynamic prune ticker + emergency size-based pruner |

## Import rules

- `endpoint`, `event`, `auth`, `system`, and `metrics` must not import `bridge` or `api`
- `bridge` must not import `event`
- Only `api` and `cmd/server` compose dependencies

## Dependency injection

`main` constructs concrete stores (`auth`, `system`, `endpoint`, `event`, `metrics`) and the WebSocket hub, injects narrow interfaces into `api.Server`, starts the dynamic retention pruner, serves HTTP, and handles OS shutdown signals.

## Extension seams

| Seam | Future plugs |
| --- | --- |
| Ingest → `Dispatcher.Dispatch` | Provider parsers (read-only), signature checks |
| `bridge.Dispatcher` | CLI agent (Phase 2), multi-tab bridges |
| Event status machine | Notifications, outbound relays |
| `/v1/*` route group | Granular team RBAC, OAuth providers |
| Numbered SQL migrations | Additive schema only |
| `web/hooks` + `types` | New dashboard pages |

## Frozen path

`ReadAll` → `raw_body` → store → dispatch exact bytes. Features may observe; must not re-serialize the body.
