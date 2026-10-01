CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE webhook_endpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    secret_key VARCHAR(255) NOT NULL,
    forward_to TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
    method VARCHAR(10) NOT NULL,
    path TEXT NOT NULL,
    headers JSONB NOT NULL DEFAULT '{}'::jsonb,
    query_params JSONB NOT NULL DEFAULT '{}'::jsonb,
    body JSONB,
    raw_body TEXT NOT NULL,
    content_type VARCHAR(255),
    ip_address VARCHAR(45),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    forwarding_status TEXT NOT NULL DEFAULT 'RECEIVED',
    forwarded_at TIMESTAMPTZ,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
);

CREATE INDEX idx_webhook_events_endpoint_received
ON webhook_events(endpoint_id, received_at DESC);

CREATE TABLE event_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES webhook_events(id) ON DELETE CASCADE,
    endpoint_target TEXT NOT NULL,
    response_status INTEGER,
    response_headers JSONB DEFAULT '{}'::jsonb,
    response_body TEXT,
    duration_ms INTEGER NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    error TEXT
);

CREATE INDEX idx_event_attempts_event_id
ON event_attempts(event_id);
