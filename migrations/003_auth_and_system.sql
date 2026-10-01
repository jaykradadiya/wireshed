CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'user',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

ALTER TABLE webhook_endpoints
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS device_id VARCHAR(64),
ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'public',
ADD COLUMN IF NOT EXISTS custom_response_code INTEGER DEFAULT 202,
ADD COLUMN IF NOT EXISTS custom_response_body TEXT DEFAULT '{"status":"accepted"}',
ADD COLUMN IF NOT EXISTS custom_response_headers JSONB DEFAULT '{"Content-Type":"application/json"}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_user_id ON webhook_endpoints(user_id);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_device_id ON webhook_endpoints(device_id);

CREATE TABLE IF NOT EXISTS system_configs (
    key VARCHAR(64) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_configs (key, value) VALUES
('retention_hours', '72'::jsonb),
('max_db_size_mb', '400'::jsonb),
('anonymous_retention_hours', '24'::jsonb)
ON CONFLICT (key) DO NOTHING;
