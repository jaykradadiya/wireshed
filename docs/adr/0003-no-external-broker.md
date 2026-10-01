# ADR 0003: No external message broker

## Status

Accepted

## Context

Free-tier targets forbid heavy infra. Redis/NATS/RabbitMQ add ops cost and RAM.

## Decision

Durability is PostgreSQL. Live fan-out is in-process WebSocket hub. No external broker in MVP.

## Consequences

- Single-node fan-out only (acceptable for MVP).
- Reconnect flush reads `QUEUED`/`FAILED` from Postgres.
- Horizontal multi-instance broadcast would need a future ADR.
