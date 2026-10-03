INSERT INTO system_configs (key, value)
VALUES ('max_events_per_endpoint', '100'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE webhook_endpoints
ADD COLUMN IF NOT EXISTS max_stored_events INTEGER;

CREATE INDEX IF NOT EXISTS idx_webhook_events_endpoint_received
ON webhook_events(endpoint_id, received_at DESC);
