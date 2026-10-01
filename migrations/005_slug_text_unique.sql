ALTER TABLE webhook_endpoints ALTER COLUMN slug TYPE TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_endpoints_slug ON webhook_endpoints(slug);
