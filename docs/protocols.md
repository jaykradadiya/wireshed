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
| GET | `/v1/endpoints` | Device ID, Bearer, or Admin | List caller's endpoints; optional `?workspace_id=` |
| POST | `/v1/endpoints/claim` | Bearer JWT + `X-Device-ID` | Associate anonymous device endpoints to user account |
| PATCH | `/v1/endpoints/{id}` | Owner, Capability, or Admin | Update name / forward_to / visibility / pause / limits / retries / `strict_ordering` (omit key = unchanged) |
| DELETE | `/v1/endpoints/{id}` | Owner, Capability, or Admin | Delete endpoint + cascading events |
| GET | `/v1/endpoints/{slug}/events`| Owner, Capability, or Admin | List events (403 if private and unauthorized) |
| POST | `/v1/endpoints/{slug}/test` | Owner, Capability, or Admin | Inject synthetic test webhook |
| GET | `/v1/events/{id}` | Owner, Capability, or Admin | Retrieve single event + forward attempts |
| DELETE | `/v1/events/{id}` | Owner, Capability, or Admin | Delete single event |
| POST | `/v1/events/{id}/replay` | Owner, Capability, or Admin | Re-dispatch stored payload to bridge |
| GET | `/v1/bridge` | query `token` (+ JWT if private) | WebSocket bridge |

### Super Admin Governance & Observability (advanced)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/v1/admin/metrics` | `super_admin` | DB size, table counts, Go heap RAM, active WS |
| GET | `/v1/admin/users` | `super_admin` | List all registered users |
| POST | `/v1/admin/users/{id}/impersonate`| `super_admin` | Issue short-lived token to view app as that user |
| GET | `/v1/admin/config` | `super_admin` | View dynamic retention hours and DB size limit |
| PATCH | `/v1/admin/config` | `super_admin` | Update retention hours or max DB size threshold |
| GET | `/v1/admin/endpoints` | `super_admin` | Inspect all anonymous and user endpoints |
| GET | `/v1/admin/organizations` | `super_admin` | List all organizations |

### Organizations and workspaces (advanced)

Roles: `owner` \| `admin` \| `developer` \| `viewer`. Super admin bypasses membership checks. Auth for shared endpoints is **workspace membership**.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/v1/organizations` | Bearer JWT | List orgs the caller belongs to |
| GET | `/v1/organizations/{id}` | Org member or super admin | Get org |
| GET | `/v1/organizations/{id}/members` | Owner/Admin | List members |
| PATCH | `/v1/organizations/{id}/members/{userID}` | Owner/Admin | Set member role (`{"role","reason?"}`) |
| POST | `/v1/organizations/{id}/invitations` | Owner/Admin | Create invite (`{"role","email"}`) → `{invitation, token}` (dashboard shows `/#/invite/<token>`; accept must match `email`) |
| POST | `/v1/invitations/accept` | Bearer JWT | Accept invite (`{"token"}`); JWT email must match invite → `{organization_id}` |
| POST | `/v1/organizations/{id}/workspaces` | Owner/Admin | Create workspace |
| GET | `/v1/organizations/{id}/workspaces` | Org member | List workspaces |
| PATCH | `/v1/workspaces/{id}` | Owner/Admin | Update name / `retention_hours` / `clear_retention` |
| DELETE | `/v1/workspaces/{id}` | Owner/Admin | Delete workspace (fails if endpoints exist) |
| GET | `/v1/organizations/{id}/audit-log` | Owner/Admin | Paginated audit (`entries,total,limit,offset`; filters via query) |
| POST | `/v1/organizations/{id}/disable` | Owner | Soft-disable org (`{"reason?"}`) |
| POST | `/v1/organizations/{id}/restore` | Owner | Restore org |
| POST | `/v1/organizations/{id}/transfer-ownership` | Owner | Transfer (`{"new_owner_user_id","reason?"}`) |

### Endpoint controls, dead letters, replay jobs

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/v1/endpoints/{id}/ip-rules` | Owner / Admin | `{rules:[{id,cidr,action}]}` |
| PUT | `/v1/endpoints/{id}/ip-rules` | Owner / Admin | Replace-all rules body `{rules:[{cidr,action}]}` |
| GET | `/v1/endpoints/{slug}/dead-letters` | Owner / capability / Admin | List dead-lettered events |
| POST | `/v1/endpoints/{slug}/dead-letters/discard` | Owner / Admin | Discard (`{"event_ids"?}` or all) |
| POST | `/v1/endpoints/{slug}/dead-letters/requeue` | Owner / Admin | Requeue into delivery |
| POST | `/v1/endpoints/{slug}/replays` | Owner / Admin | Create bulk replay job; filter via query (`status`, `method`, `from`, `to`, …) → `{job}` |
| GET | `/v1/endpoints/{slug}/replays` | Owner / Admin | List jobs `{jobs}` |
| GET | `/v1/replays/{id}` | Owner / Admin | Single job `{job}` |

Forwarding statuses: `RECEIVED`, `FORWARDING`, `FORWARDED`, `FAILED`, `QUEUED`, `RETRY_SCHEDULED`, `DEAD_LETTERED`. See [system-design.md](./system-design.md).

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

`raw_body` is the original request body as text. When the body is not valid text (NUL bytes or invalid UTF-8), the frame also has `raw_body_base64` with the original bytes, and receivers must forward those instead.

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
