# Protocols

## REST

### Ingest & Health

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | none | Readiness: `200 ok` if DB ping succeeds; `503` if not |
| POST | `/h/{slug}` | none | Public ingest (returns custom status/body or default `202 accepted`) |

### Public Authentication

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/v1/auth/signup` | none | Register new user account with email & password |
| POST | `/v1/auth/login` | none | Exchange credentials for HS256 JWT bearer token |
| GET | `/v1/auth/me` | Bearer JWT | Retrieve current user profile and impersonation state |

### Endpoints & Events (Scoped)

| Method | Path | Auth Scope | Purpose |
| --- | --- | --- | --- |
| POST | `/v1/endpoints` | Device ID or Bearer JWT | Create endpoint (`public` or `private`, custom status) |
| GET | `/v1/endpoints` | Device ID, Bearer, or Admin | List caller's endpoints (or all if admin) |
| POST | `/v1/endpoints/claim` | Bearer JWT + `X-Device-ID` | Associate anonymous device endpoints to user account |
| PATCH | `/v1/endpoints/{id}` | Owner, Capability, or Admin | Update name / forward_to / visibility / status |
| DELETE | `/v1/endpoints/{id}` | Owner, Capability, or Admin | Delete endpoint + cascading events |
| GET | `/v1/endpoints/{slug}/events`| Owner, Capability, or Admin | List events (403 if private and unauthorized) |
| POST | `/v1/endpoints/{slug}/test` | Owner, Capability, or Admin | Inject synthetic test webhook |
| GET | `/v1/events/{id}` | Owner, Capability, or Admin | Retrieve single event + forward attempts |
| DELETE | `/v1/events/{id}` | Owner, Capability, or Admin | Delete single event |
| POST | `/v1/events/{id}/replay` | Owner, Capability, or Admin | Re-dispatch stored payload to bridge |
| GET | `/v1/bridge` | query `token` (+ JWT if private) | WebSocket bridge |

### Super Admin Governance & Observability

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/v1/admin/metrics` | `super_admin` \| `X-Admin-Key` | DB size, table counts, Go heap RAM, active WS |
| GET | `/v1/admin/users` | `super_admin` \| `X-Admin-Key` | List all registered users |
| POST | `/v1/admin/users/{id}/impersonate`| `super_admin` \| `X-Admin-Key` | Issue short-lived token to view app as that user |
| GET | `/v1/admin/config` | `super_admin` \| `X-Admin-Key` | View dynamic retention hours and DB size limit |
| PATCH | `/v1/admin/config` | `super_admin` \| `X-Admin-Key` | Update retention hours or max DB size threshold |
| GET | `/v1/admin/endpoints` | `super_admin` \| `X-Admin-Key` | Inspect all anonymous and user endpoints |

## WebSocket frames

### event:dispatch (server → browser)

```json
{
  "type": "event:dispatch",
  "event_id": "…",
  "method": "POST",
  "path": "/h/abc",
  "headers": {},
  "query_params": {},
  "raw_body": "…",
  "forward_to": "http://localhost:8000/api/webhook"
}
```

`raw_body` is the exact original request body as a string of those bytes.

### event:ack (browser → server)

```json
{
  "type": "event:ack",
  "event_id": "…",
  "status_code": 200,
  "headers": {},
  "body": "…",
  "duration_ms": 42,
  "error": ""
}
```

### event:updated (server → browser)

Broadcast after status changes so the live feed stays current.
