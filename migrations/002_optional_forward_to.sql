ALTER TABLE webhook_endpoints
    ALTER COLUMN forward_to SET DEFAULT '';

UPDATE webhook_endpoints
SET forward_to = ''
WHERE forward_to IS NULL;
