CREATE INDEX IF NOT EXISTS idx_webhook_events_received_at
ON webhook_events (received_at ASC);

