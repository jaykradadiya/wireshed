# Data model

## webhook_endpoints

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| name | VARCHAR(255) | |
| slug | VARCHAR(100) UNIQUE | Public path `/h/{slug}` |
| secret_key | VARCHAR(255) | Bridge auth token |
| forward_to | TEXT | Local target URL (optional; empty = inspect-only) |
| is_active | BOOLEAN | |
| created_at | TIMESTAMPTZ | |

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

Index (only): `(endpoint_id, received_at DESC)`.

## event_attempts

One row per local forward try: target, status, headers, body, duration_ms, error, attempted_at.

## Retention

Delete events older than 72 hours every 60 minutes. Attempts cascade.
