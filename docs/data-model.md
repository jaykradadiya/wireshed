# Data model

## users

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| email | VARCHAR(255) UNIQUE | Lowercase, indexed |
| password_hash | VARCHAR(255) | Bcrypt hash (cost 10) |
| role | VARCHAR(32) | `super_admin` \| `user` |
| is_active | BOOLEAN | Default true |
| created_at | TIMESTAMPTZ | Default NOW() |

## webhook_endpoints

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| user_id | UUID FK nullable | REFERENCES users(id) ON DELETE CASCADE |
| device_id | VARCHAR(64) nullable | Anonymous browser identity (indexed) |
| name | VARCHAR(255) | |
| slug | VARCHAR(100) UNIQUE | Public path `/h/{slug}` |
| secret_key | VARCHAR(255) | Bridge auth & capability token |
| forward_to | TEXT | Local target URL (optional; empty = inspect-only) |
| visibility | VARCHAR(20) | `public` \| `private` (default `public`) |
| custom_response_code | INTEGER | Default 202 (e.g. 200, 204) |
| custom_response_body | TEXT | Default `{"status":"accepted"}` |
| custom_response_headers | JSONB | Default `{"Content-Type":"application/json"}` |
| is_active | BOOLEAN | |
| created_at | TIMESTAMPTZ | |

Indexes: `(endpoint_id, received_at DESC)`, `idx_webhook_endpoints_user_id`, `idx_webhook_endpoints_device_id`.

## webhook_events

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | Correlation id |
| endpoint_id | UUID FK | CASCADE |
| method, path | | |
| headers, query_params | JSONB | |
| body | JSONB nullable | Best-effort parse only |
| raw_body | TEXT NOT NULL | Exact bytes |
| content_type, ip_address | | |
| received_at | TIMESTAMPTZ | |
| forwarding_status | TEXT | `RECEIVED\|FORWARDING\|FORWARDED\|FAILED\|QUEUED` |
| forwarded_at | TIMESTAMPTZ nullable | |
| attempt_count | INT | |
| last_error | TEXT nullable | |

## event_attempts

One row per local forward try: target, status, headers, body, duration_ms, error, attempted_at.

## system_configs

| Column | Type | Notes |
| --- | --- | --- |
| key | VARCHAR(64) PK | e.g. `retention_hours`, `max_db_size_mb` |
| value | JSONB NOT NULL | Typed configuration values |
| updated_at | TIMESTAMPTZ | Default NOW() |

## Retention & Governance

1. **Hourly Dynamic Prune**: Deletes events older than `retention_hours` (configurable via `system_configs`, default 72h). Attempts cascade.
2. **Emergency Disk Pruning**: If `pg_database_size()` exceeds `max_db_size_mb` (default 400 MB), the pruner automatically deletes the oldest 1,000 events to prevent disk-full crashes.
