# ADR 0005: Multi-tenancy, user authentication, and system governance

## Status

Accepted

## Context

WireShed previously relied on a single global `ADMIN_API_KEY`, exposing all endpoints and webhooks to any client possessing the key. In addition, fixed retention (72 hours) risked out-of-disk crashes when high-volume webhooks exceeded the 0.5 GB disk budget.

## Decision

1. **3-Tier Identity**:
   - **Anonymous**: Device-scoped via `X-Device-ID` stored in browser `localStorage`.
   - **Registered User**: Account creation via `POST /v1/auth/signup` and JWT authentication. Endpoints can be marked `public` or `private`.
   - **Super Admin**: Exactly one person in the entire system can hold the `super_admin` role, enforced by PostgreSQL partial unique index `idx_users_single_super_admin` and API validation (`403 Forbidden` on duplicate super admin creation). The Admin Console UI is strictly visible to this single authenticated administrator. Full oversight across all tenants, live system metrics (`/v1/admin/metrics`), dynamic config management, and user impersonation.
2. **Capability Token Sharing**: Public endpoints can be viewed across devices via capability tokens (`X-Endpoint-Token: {secret_key}`) without requiring login.
3. **Dynamic Retention & Emergency Pruner**:
   - `system_configs` table stores live runtime settings (`retention_hours`, `max_db_size_mb`).
   - Hourly pruner deletes events older than `retention_hours`.
   - If `pg_database_size()` exceeds `max_db_size_mb` (default 400 MB), an emergency prune automatically evicts the oldest batch of events.
4. **Standard Library Cryptography**: Password hashing via `bcrypt` and HS256 JWT tokens implemented using Go standard library (`crypto/hmac`, `crypto/sha256`), introducing zero external heavy dependencies.

## Consequences

- Endpoints are isolated by user and device ID.
- Private endpoints return `403 Forbidden` to unauthorized viewers.
- Storage is protected against sudden disk exhaustion.
- Developers can migrate anonymous webhooks into permanent accounts via `POST /v1/endpoints/claim`.
