# Architecture

WireShed is a single Go monolith (`cmd/server`) plus a React dashboard (`web/`).

## Packages

| Package | Responsibility |
| --- | --- |
| `cmd/server` | DI wiring, listen, graceful shutdown |
| `internal/config` | Environment config |
| `internal/database` | `pgxpool` + embedded migrations |
| `internal/auth` | User domain, bcrypt password hashing, HS256 JWT tokens, impersonation |
| `internal/organization` | Orgs, workspaces, members, invites, workspace API tokens, audit log |
| `internal/system` | Dynamic runtime configuration (`system_configs` table) |
| `internal/metrics` | System observability (Postgres DB size, table counts, Go runtime memory) |
| `internal/endpoint` | Endpoint domain + store + scoping (device/user/visibility/workspace) |
| `internal/event` | Event/attempt domain + store + status transitions + DLQ + replay jobs |
| `internal/bridge` | WebSocket hub (`Dispatcher`) |
| `internal/api` | HTTP adapters, CORS, auth middleware, Super Admin governance |
| `internal/retention` | Hourly dynamic prune ticker + emergency size-based pruner |

## Import rules

- `endpoint`, `event`, `auth`, `organization`, `system`, and `metrics` must not import `bridge` or `api`
- `bridge` must not import `event`
- Only `api` and `cmd/server` compose dependencies

## Dependency injection

`main` constructs concrete stores (`auth`, `organization`, `system`, `endpoint`, `event`, `metrics`) and the WebSocket hub, injects narrow interfaces into `api.Server`, starts the dynamic retention pruner, serves HTTP, and handles OS shutdown signals.

## Frozen path

`ReadAll` → `raw_body` (plus `raw_bytes` when the body is not valid text) → store → dispatch exact bytes. Accepting a webhook takes one read and one write; a rate limit or forwarding adds one or two more (see [benchmarks](benchmarks.md)). Features may observe; must not re-serialize the body.
