# ADR 0001: Store-first ingest

## Status

Accepted

## Context

Webhook providers retry on non-2xx. Localhost and the browser bridge are unreliable. Losing events when the DB write is async after `202` violates the product promise.

## Decision

Synchronously INSERT the event with `forwarding_status=RECEIVED` before returning HTTP `202`. Forward to the bridge after persist. If no clients are connected, mark `QUEUED`.

## Consequences

- Slightly higher ingest latency; acceptable under 5 MiB bodies and MaxConns 20.
- Graceful shutdown no longer needs to drain an ingest durability channel.
- External ACK and local processing remain independent.
