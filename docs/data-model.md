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
| is_paused | BOOLEAN | Default false — reject new ingest when true |
| maintenance_reason | TEXT nullable | |
| max_body_bytes | BIGINT nullable | Ingest body cap override |
| rate_limit_per_minute | INTEGER nullable | |
| response_mode | VARCHAR(32) | `immediate` \| `wait_for_forward` |
| retention_hours | INTEGER nullable | Per-endpoint override |
| retry_max_attempts | INTEGER | Default 2 |
| retry_window_hours | INTEGER | Default 24 |
| retry_initial_delay_seconds | INTEGER | Default 60 |
| retry_backoff_multiplier | NUMERIC | Default 2.0 |
| strict_ordering | BOOLEAN | Default false |
| delivery_receiver_user_id | UUID nullable | |
| workspace_id | UUID nullable | FK workspaces |
| created_by_user_id | UUID nullable | |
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
| raw_body | TEXT NOT NULL | Body as text; exact unless `raw_bytes` is set |
| raw_bytes | BYTEA nullable | Original bytes, set only when the body has NUL bytes or invalid UTF-8 |
| content_type, ip_address | | |
| received_at | TIMESTAMPTZ | |
| forwarding_status | TEXT | `RECEIVED\|FORWARDING\|FORWARDED\|FAILED\|QUEUED\|RETRY_SCHEDULED\|DEAD_LETTERED` |
| forwarded_at | TIMESTAMPTZ nullable | |
| attempt_count | INT | |
| last_error | TEXT nullable | |
| next_attempt_at | TIMESTAMPTZ nullable | Delivery scheduler |
| delivery_deadline_at | TIMESTAMPTZ nullable | |
| dead_lettered_at | TIMESTAMPTZ nullable | |

## event_attempts

One row per local forward try: target, status, headers, body, duration_ms, error, attempted_at.

## endpoint_ip_rules

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| endpoint_id | UUID FK | CASCADE |
| cidr | CIDR | |
| action | VARCHAR(8) | `allow` \| `block` |
| created_at | TIMESTAMPTZ | |

## organizations

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| name | VARCHAR(255) | |
| is_active | BOOLEAN | Soft-disable |
| created_at | TIMESTAMPTZ | |

## workspaces

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | CASCADE |
| name | VARCHAR(255) | Unique per org |
| retention_hours | INTEGER nullable | Override |
| created_at | TIMESTAMPTZ | |

## organization_members

PK `(organization_id, user_id)`. Role: `owner` \| `admin` \| `developer` \| `viewer`.

## organization_invitations

One-time invite: `email` (intended invitee, stored lowercased), `token_hash` (SHA-256 hex of raw token), `role` (`admin`\|`developer`\|`viewer`), `expires_at` (7 days), optional `accepted_*`. Accept requires the signed-in user's email to match.

## workspace_api_tokens

Workspace-scoped capability tokens: `token_hash`, `scopes` JSONB, optional `endpoint_ids`, `revoked_at`.

## audit_log

Org/workspace actions: `actor_user_id`, `action`, `resource_type`, `resource_id`, `reason`, `metadata`, indexed `(organization_id, created_at DESC)`.

## replay_jobs / replay_job_events

Bulk replay: job status `PENDING`\|`RUNNING`\|`COMPLETED`\|`FAILED`\|`CANCELLED`; counts; filter JSONB. Join table tracks per-event dispatch.

## system_configs

| Column | Type | Notes |
| --- | --- | --- |
| key | VARCHAR(64) PK | e.g. `retention_hours`, `max_db_size_mb` |
| value | JSONB NOT NULL | Typed configuration values |
| updated_at | TIMESTAMPTZ | Default NOW() |

## Retention

1. **Hourly Dynamic Prune**: Deletes events older than `retention_hours` (configurable via `system_configs`, default 72h; workspace/endpoint overrides apply where set). Attempts cascade.
2. **Emergency Disk Pruning**: If `pg_database_size()` exceeds `max_db_size_mb` (default 400 MB), the pruner automatically deletes the oldest 1,000 events to prevent disk-full crashes.
3. **Personal workspace**: On signup, each user gets a personal organization + Default workspace (migration `008`; environments removed in `010`). Capacity numbers: [system-design.md](./system-design.md#capacity).