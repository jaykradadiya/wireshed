CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL CHECK (role IN ('admin', 'developer', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (workspace_id, user_id)
);

INSERT INTO workspace_members (workspace_id, user_id, role)
SELECT w.id, m.user_id,
    CASE m.role
        WHEN 'owner' THEN 'admin'
        WHEN 'admin' THEN 'admin'
        ELSE m.role
    END
FROM workspaces w
JOIN organization_members m ON m.organization_id = w.organization_id
ON CONFLICT DO NOTHING;
