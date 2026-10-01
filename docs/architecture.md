# Architecture

WireShed is a single Go monolith (`cmd/server`) plus a React dashboard (`web/`).

## Packages

| Package | Responsibility |
| --- | --- |
| `cmd/server` | DI wiring, listen, graceful shutdown |
| `internal/config` | Env config |
| `internal/database` | `pgxpool` + embedded migrations |
| `internal/endpoint` | Endpoint domain + store |
| `internal/event` | Event/attempt domain + store + status transitions |
| `internal/bridge` | WebSocket hub (`Dispatcher`) |
| `internal/api` | HTTP adapters, CORS, admin key |
| `internal/retention` | 72h prune ticker |

## Import rules

- `endpoint` / `event` must not import `bridge` or `api`
- `bridge` must not import `event`
- Only `api` and `cmd/server` compose dependencies

## Dependency injection

`main` constructs concrete stores and hub, injects interfaces into `api.Server`, starts retention, serves HTTP, handles signals.

## Extension seams

| Seam | Future plugs |
| --- | --- |
| Ingest → `Dispatcher.Dispatch` | Provider parsers (read-only), signature checks |
| `bridge.Dispatcher` | CLI agent (Phase 2), multi-tab bridges |
| Event status machine | Notifications, outbound relays |
| `/v1/*` route group | Auth, teams |
| Numbered SQL migrations | Additive schema only |
| `web/hooks` + `types` | New dashboard pages |

## Frozen path

`ReadAll` → `raw_body` → store → dispatch exact bytes. Features may observe; must not re-serialize the body.
