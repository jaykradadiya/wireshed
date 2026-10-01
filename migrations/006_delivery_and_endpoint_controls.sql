-- Durable delivery scheduling and endpoint safety controls.  All defaults retain
-- the behaviour of endpoints that existed before this migration.
ALTER TABLE webhook_endpoints
    ADD COLUMN IF NOT EXISTS is_paused BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS maintenance_reason TEXT,
    ADD COLUMN IF NOT EXISTS max_body_bytes BIGINT,
    ADD COLUMN IF NOT EXISTS rate_limit_per_minute INTEGER,
    ADD COLUMN IF NOT EXISTS response_mode VARCHAR(32) NOT NULL DEFAULT 'immediate',
    ADD COLUMN IF NOT EXISTS retention_hours INTEGER,
    ADD COLUMN IF NOT EXISTS retry_max_attempts INTEGER NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS retry_window_hours INTEGER NOT NULL DEFAULT 24,
    ADD COLUMN IF NOT EXISTS retry_initial_delay_seconds INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS retry_backoff_multiplier NUMERIC(4,2) NOT NULL DEFAULT 2.0,
    ADD COLUMN IF NOT EXISTS strict_ordering BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS delivery_receiver_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE webhook_events
    ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS delivery_deadline_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_webhook_events_due_delivery
    ON webhook_events (next_attempt_at)
    WHERE forwarding_status IN ('QUEUED', 'RETRY_SCHEDULED');

CREATE TABLE IF NOT EXISTS event_delivery_timeline (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES webhook_events(id) ON DELETE CASCADE,
    type VARCHAR(48) NOT NULL,
    message TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_delivery_timeline_event
    ON event_delivery_timeline (event_id, created_at ASC);

CREATE TABLE IF NOT EXISTS endpoint_ip_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
    cidr CIDR NOT NULL,
    action VARCHAR(8) NOT NULL CHECK (action IN ('allow', 'block')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_endpoint_ip_rules_endpoint ON endpoint_ip_rules(endpoint_id);

CREATE TABLE IF NOT EXISTS endpoint_rate_windows (
    endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
    window_started_at TIMESTAMPTZ NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (endpoint_id, window_started_at)
);
