# Extending WireShed

## Checklist

1. Additive migration under `migrations/` if schema changes
2. Store method in the owning domain package (`endpoint` / `event`)
3. Narrow interface update if `api` needs a new dependency
4. HTTP handler in `internal/api` (public `/h/*` or admin `/v1/*`)
5. Wire in `cmd/server` only if new concrete type
6. Types + hook + UI in `web/` if user-facing
7. Update `docs/protocols.md` / `data-model.md` / `dashboard.md` when user-facing
8. Add ADR under `docs/adr/` for locked decisions

## Do not

- Re-serialize `raw_body`
- Import `bridge` from `event` or `endpoint`
- Put SQL in `api` or HTTP in stores
- Add Redis/ORM/microservices for MVP features
- Scaffold `cmd/wireshed/` before Phase 2

## Examples

| Feature | Where |
| --- | --- |
| New admin field on endpoint | migration + `endpoint` store + PATCH handler + EndpointPanel |
| New org capability | `organization` store + `/v1/organizations…` + OrgSettingsModal / ScopeContext |
| Slack on FAILED | new package observing status transitions; compose in `main` |
| CLI tunnel | Phase 2 `cmd/wireshed` + existing `Dispatcher` frames |
| Full-text search | GIN index only when UI needs it + ADR |
