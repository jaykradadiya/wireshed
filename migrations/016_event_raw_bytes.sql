-- raw_body is TEXT, which cannot hold NUL bytes or invalid UTF-8. raw_bytes keeps
-- the original request body for those payloads only; NULL means raw_body is exact
-- (for events saved after this migration; older ones have no original to keep).
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS raw_bytes BYTEA;
