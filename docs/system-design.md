# System design

## Core invariant

External webhook acknowledged ≠ local API successfully processed. One `event_id` correlates cloud receive, forward attempts, and local response.

## Ingest flow

1. Provider `POST /h/{slug}`
2. Resolve active endpoint
3. Cap body at 5 MiB (`MaxBytesReader`)
4. Read raw `[]byte` (no mutation)
5. Sync INSERT `forwarding_status=RECEIVED`
6. Return configured `custom_response_code` (default `202`) + `custom_response_body` (default `{"event_id":"...","status":"accepted"}`)
7. Set `FORWARDING` and `Dispatcher.Dispatch`
8. If no bridge clients → `QUEUED`
9. On ack success → `FORWARDED` + attempt row
10. On ack failure without an HTTP response → prefer `QUEUED` for retry; after `MaxAutoForwardAttempts` (2) automatic failures → terminal `FAILED`
11. Inspect-only / disabled-forward terminal errors stay out of the auto retry queue

## Scoping & Multi-Tenancy

- **Anonymous Mode**: Endpoints created without login are tagged with `device_id` (from browser local storage) and start as `visibility=public`.
- **User Mode**: Registered users create `public` or `private` endpoints. Private endpoints reject unauthenticated access (`403 Forbidden`).
- **Endpoint Claiming**: Users can claim endpoints created on their device via `POST /v1/endpoints/claim`.
- **Capability Access**: Public endpoints can be viewed from other devices via `X-Endpoint-Token: {secret_key}` without requiring an account.

## Browser bridge

Dashboard opens `GET /v1/bridge?slug=&token=`. When local forwarding is enabled, the browser `fetch`es `forward_to` with exact raw bytes and sends `event:ack`.

CORS and Private Network Access must allow the WireShed origin on the local API.

### Forwarding diagnostics

Use the event ID from the dashboard’s **Delivery → Forwarding trace** to correlate the dashboard browser console, the Interceptor service worker console (`chrome://extensions` → WireShed Interceptor → **Inspect views: service worker**), and backend logs. For Docker Compose, follow backend logs with `docker compose logs -f server`. The extension popup also lists recent local requests with their event IDs.

## Queue / retry

Events are never deleted because localhost failed. On bridge reconnect, server re-dispatches pending `QUEUED`/`FAILED`/`FORWARDING` events with `attempt_count < 2` (batched). After two automatic failures an event stays `FAILED` until an operator uses Replay.

## Test Live API / Replay

`POST /v1/endpoints/{slug}/test` injects a sample JSON payload through the same pipeline. Replay re-dispatches an existing event's `raw_body` without a new external POST and is not capped by the automatic attempt limit.

## Capacity & Governance

| Limit | Value | Notes |
| --- | --- | --- |
| RAM target | 512 MB | Container memory budget |
| Max body | 5 MiB | Enforced via `MaxBytesReader` |
| pgxpool MaxConns | 20 | Connection limit |
| WS outbound buffer | 256 | Per client channel capacity |
| Auto forward attempts | 2 | Capped before manual Replay |
| Retention age | 72 hours (configurable) | Hourly prune ticker from `system_configs` |
| Emergency size threshold | 400 MB (configurable) | Deletes oldest events if DB exceeds limit |
| Disk target | ~0.5 GB | Volume boundary |
