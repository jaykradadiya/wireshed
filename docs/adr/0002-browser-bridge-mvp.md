# ADR 0002: Browser bridge MVP

## Status

Accepted

## Context

Localhost triggering can use a Go CLI agent or a browser WebSocket that `fetch`es localhost. CLI needs install; browser is zero-install but requires an open tab and CORS/PNA.

## Decision

MVP uses the browser bridge only. Go CLI (`cmd/wireshed`) is Phase 2. Rules for the CLI live in `.cursor/rules/wireshed-cli.mdc` but the binary is not scaffolded in MVP.

## Consequences

- Faster UX to first forward.
- Document CORS/PNA requirements in the UI.
- Shared WS frame protocol allows a future CLI to reuse the hub.
