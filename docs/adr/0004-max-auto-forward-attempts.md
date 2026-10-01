# ADR 0004: Cap automatic forward attempts

## Status

Accepted

## Context

Bridge reconnect was re-dispatching every `QUEUED`/`FAILED`/`FORWARDING` event with no attempt ceiling, so a single event could accumulate many automatic attempts (e.g. FORWARDED after 6 tries).

## Decision

Automatic forward attempts are capped at `MaxAutoForwardAttempts` (2).

- Reconnect flush only selects pending events with `attempt_count < 2`.
- After the 2nd failed ack, status is forced to `FAILED` (not `QUEUED`) so the event leaves the auto queue.
- Manual Replay (`POST /v1/events/{id}/replay`) is unrestricted and may raise `attempt_count` further.

## Consequences

- Operators must use Replay after two automatic failures.
- Inspect-only / no-client queueing with `attempt_count = 0` still flushes on connect (first real attempt).
