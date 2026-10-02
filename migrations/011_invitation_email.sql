ALTER TABLE organization_invitations
    ADD COLUMN IF NOT EXISTS email VARCHAR(255);

UPDATE organization_invitations
SET email = ''
WHERE email IS NULL;

ALTER TABLE organization_invitations
    ALTER COLUMN email SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_organization_invitations_email
    ON organization_invitations (organization_id, lower(email))
    WHERE accepted_at IS NULL;
