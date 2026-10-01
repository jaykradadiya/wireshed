-- Existing registered users receive the same personal workspace created for
-- newly registered users. Anonymous/device-only endpoints remain unassigned.
INSERT INTO organizations (name)
SELECT u.email || '''s Organization'
FROM users u
WHERE NOT EXISTS (
    SELECT 1 FROM organization_members m WHERE m.user_id = u.id
);

INSERT INTO organization_members (organization_id, user_id, role)
SELECT o.id, u.id, 'owner'
FROM users u
JOIN organizations o ON o.name = u.email || '''s Organization'
WHERE NOT EXISTS (
    SELECT 1 FROM organization_members m WHERE m.organization_id = o.id AND m.user_id = u.id
);

INSERT INTO workspaces (organization_id, name)
SELECT o.id, 'Default'
FROM organizations o
WHERE NOT EXISTS (SELECT 1 FROM workspaces w WHERE w.organization_id = o.id);

INSERT INTO environments (workspace_id, name)
SELECT w.id, 'Development'
FROM workspaces w
WHERE NOT EXISTS (SELECT 1 FROM environments e WHERE e.workspace_id = w.id AND e.name = 'Development');

UPDATE webhook_endpoints ep
SET workspace_id = w.id,
    environment_id = env.id,
    created_by_user_id = COALESCE(ep.created_by_user_id, ep.user_id),
    delivery_receiver_user_id = COALESCE(ep.delivery_receiver_user_id, ep.user_id)
FROM organization_members m
JOIN workspaces w ON w.organization_id = m.organization_id AND w.name = 'Default'
JOIN environments env ON env.workspace_id = w.id AND env.name = 'Development'
WHERE ep.user_id = m.user_id AND ep.workspace_id IS NULL;
