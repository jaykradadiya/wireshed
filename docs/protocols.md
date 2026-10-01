# Protocols

## REST

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | none | Readiness: `200 ok` if DB ping succeeds; `503` if not |
| POST | `/h/{slug}` | none | Public ingest |
| POST | `/v1/endpoints` | `X-Admin-Key` | Create |
| GET | `/v1/endpoints` | `X-Admin-Key` | List |
| PATCH | `/v1/endpoints/{id}` | `X-Admin-Key` | Update name / forward_to / is_active |
| DELETE | `/v1/endpoints/{id}` | `X-Admin-Key` | Delete endpoint + events |
| GET | `/v1/endpoints/{slug}/events` | `X-Admin-Key` | List events |
| GET | `/v1/events/{id}` | `X-Admin-Key` | Event + attempts |
| DELETE | `/v1/events/{id}` | `X-Admin-Key` | Delete one event |
| POST | `/v1/events/{id}/replay` | `X-Admin-Key` | Re-dispatch |
| POST | `/v1/endpoints/{slug}/test` | `X-Admin-Key` | Synthetic event |
| GET | `/v1/bridge` | query `token` | WebSocket |

Ingest success: `202` `{"event_id":"...","status":"accepted"}`.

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
