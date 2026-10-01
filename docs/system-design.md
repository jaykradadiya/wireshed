# System design

## Core invariant

External webhook acknowledged ≠ local API successfully processed. One `event_id` correlates cloud receive, forward attempts, and local response.

## Ingest flow

1. Provider `POST /h/{slug}`
2. Resolve active endpoint
3. Cap body at 5 MiB (`MaxBytesReader`)
4. Read raw `[]byte` (no mutation)
5. Sync INSERT `forwarding_status=RECEIVED`
6. Return `202` + `event_id`
7. Set `FORWARDING` and `Dispatcher.Dispatch`
8. If no bridge clients → `QUEUED`
9. On ack success → `FORWARDED` + attempt row
10. On ack failure without an HTTP response → prefer `QUEUED` for retry; after `MaxAutoForwardAttempts` (2) automatic failures → terminal `FAILED`
11. Inspect-only / disabled-forward terminal errors stay out of the auto retry queue

## Browser bridge

Dashboard opens `GET /v1/bridge?slug=&token=`. When local forwarding is enabled, the browser `fetch`es `forward_to` with exact raw bytes and sends `event:ack`.

CORS and Private Network Access must allow the WireShed origin on the local API.

## Queue / retry

Events are never deleted because localhost failed. On bridge reconnect, server re-dispatches pending `QUEUED`/`FAILED`/`FORWARDING` events with `attempt_count < 2` (batched). After two automatic failures an event stays `FAILED` until an operator uses Replay.

## Test Live API / Replay

`POST /v1/endpoints/{slug}/test` injects a sample JSON payload through the same pipeline. Replay re-dispatches an existing event's `raw_body` without a new external POST and is not capped by the automatic attempt limit.

## Capacity

| Limit | Value |
| --- | --- |
| RAM target | 512 MB |
| Max body | 5 MiB |
| pgxpool MaxConns | 20 |
| WS outbound buffer | 256 |
| Auto forward attempts | 2 (then Replay) |
| Retention | 72 hours, prune hourly |
| Disk target | ~0.5 GB |
