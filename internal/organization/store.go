package organization

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	RoleOwner     = "owner"
	RoleAdmin     = "admin"
	RoleDeveloper = "developer"
	RoleViewer    = "viewer"

	ScopeEndpointsRead  = "endpoints:read"
	ScopeEndpointsWrite = "endpoints:write"
	ScopeEventsRead     = "events:read"
	ScopeEventsWrite    = "events:write"

	apiTokenPrefix = "wsk_"
)

type Organization struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
}
type Workspace struct {
	ID             uuid.UUID `json:"id"`
	OrganizationID uuid.UUID `json:"organization_id"`
	Name           string    `json:"name"`
	RetentionHours *int      `json:"retention_hours,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
}
type Member struct {
	OrganizationID uuid.UUID `json:"organization_id"`
	UserID         uuid.UUID `json:"user_id"`
	Email          string    `json:"email"`
	Role           string    `json:"role"`
	CreatedAt      time.Time `json:"created_at"`
}
type WorkspaceMember struct {
	WorkspaceID uuid.UUID `json:"workspace_id"`
	UserID      uuid.UUID `json:"user_id"`
	Email       string    `json:"email"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
}
type Invitation struct {
	ID             uuid.UUID `json:"id"`
	OrganizationID uuid.UUID `json:"organization_id"`
	Email          string    `json:"email"`
	Role           string    `json:"role"`
	ExpiresAt      time.Time `json:"expires_at"`
	CreatedAt      time.Time `json:"created_at"`
}

type APIToken struct {
	ID              uuid.UUID   `json:"id"`
	WorkspaceID     uuid.UUID   `json:"workspace_id"`
	Name            string      `json:"name"`
	Scopes          []string    `json:"scopes"`
	EndpointIDs     []uuid.UUID `json:"endpoint_ids"`
	CreatedByUserID *uuid.UUID  `json:"created_by_user_id,omitempty"`
	LastUsedAt      *time.Time  `json:"last_used_at,omitempty"`
	RevokedAt       *time.Time  `json:"revoked_at,omitempty"`
	CreatedAt       time.Time   `json:"created_at"`
}

// TokenContext is what a workspace API token resolves to once validated.
type TokenContext struct {
	TokenID        uuid.UUID
	WorkspaceID    uuid.UUID
	OrganizationID uuid.UUID
	Scopes         []string
	EndpointIDs    []uuid.UUID
}

type AuditEntry struct {
	ID             uuid.UUID      `json:"id"`
	OrganizationID *uuid.UUID     `json:"organization_id,omitempty"`
	WorkspaceID    *uuid.UUID     `json:"workspace_id,omitempty"`
	ActorUserID    *uuid.UUID     `json:"actor_user_id,omitempty"`
	ActorEmail     *string        `json:"actor_email,omitempty"`
	Action         string         `json:"action"`
	ResourceType   string         `json:"resource_type"`
	ResourceID     *uuid.UUID     `json:"resource_id,omitempty"`
	Reason         *string        `json:"reason,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	CreatedAt      time.Time      `json:"created_at"`
}

type AuditFilter struct {
	WorkspaceID  *uuid.UUID
	ActorUserID  *uuid.UUID
	ResourceID   *uuid.UUID
	ResourceType string
	Action       string
	Since        *time.Time
	Until        *time.Time
	Limit        int
	Offset       int
}

type Store struct{ pool *pgxpool.Pool }

func NewStore(pool *pgxpool.Pool) *Store { return &Store{pool: pool} }

func validRole(role string) bool {
	return role == RoleOwner || role == RoleAdmin || role == RoleDeveloper || role == RoleViewer
}

func validWorkspaceRole(role string) bool {
	return role == RoleAdmin || role == RoleDeveloper || role == RoleViewer
}

func orgRoleToWorkspaceRole(orgRole string) string {
	switch orgRole {
	case RoleOwner, RoleAdmin:
		return RoleAdmin
	default:
		return orgRole
	}
}

func (s *Store) seedWorkspaceMembersFromOrg(ctx context.Context, workspaceID, orgID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO workspace_members (workspace_id, user_id, role)
		SELECT $1, m.user_id,
			CASE m.role
				WHEN 'owner' THEN 'admin'
				WHEN 'admin' THEN 'admin'
				ELSE m.role
			END
		FROM organization_members m
		WHERE m.organization_id = $2
		ON CONFLICT DO NOTHING
	`, workspaceID, orgID)
	if err != nil {
		return fmt.Errorf("failed to seed workspace members: %w", err)
	}
	return nil
}

func (s *Store) ProvisionPersonal(ctx context.Context, userID uuid.UUID, email string) (Organization, Workspace, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Organization{}, Workspace{}, err
	}
	defer tx.Rollback(ctx)
	name := strings.TrimSpace(email) + "'s Organization"
	var org Organization
	err = tx.QueryRow(ctx, `INSERT INTO organizations (name) VALUES ($1) RETURNING id, name, is_active, created_at`, name).Scan(&org.ID, &org.Name, &org.IsActive, &org.CreatedAt)
	if err != nil {
		return Organization{}, Workspace{}, fmt.Errorf("create personal organization: %w", err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3)`, org.ID, userID, RoleOwner); err != nil {
		return Organization{}, Workspace{}, err
	}
	var workspace Workspace
	err = tx.QueryRow(ctx, `INSERT INTO workspaces (organization_id, name) VALUES ($1, 'Default') RETURNING id, organization_id, name, retention_hours, created_at`, org.ID).Scan(&workspace.ID, &workspace.OrganizationID, &workspace.Name, &workspace.RetentionHours, &workspace.CreatedAt)
	if err != nil {
		return Organization{}, Workspace{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Organization{}, Workspace{}, err
	}
	if err = s.seedWorkspaceMembersFromOrg(ctx, workspace.ID, org.ID); err != nil {
		return Organization{}, Workspace{}, err
	}
	return org, workspace, nil
}

func (s *Store) ListForUser(ctx context.Context, userID uuid.UUID) ([]Organization, error) {
	rows, err := s.pool.Query(ctx, `SELECT o.id,o.name,o.is_active,o.created_at FROM organizations o JOIN organization_members m ON m.organization_id=o.id WHERE m.user_id=$1 ORDER BY o.created_at`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Organization{}
	for rows.Next() {
		var o Organization
		if err := rows.Scan(&o.ID, &o.Name, &o.IsActive, &o.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

func (s *Store) ListAll(ctx context.Context) ([]Organization, error) {
	rows, err := s.pool.Query(ctx, `SELECT id,name,is_active,created_at FROM organizations ORDER BY created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Organization{}
	for rows.Next() {
		var o Organization
		if err := rows.Scan(&o.ID, &o.Name, &o.IsActive, &o.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

func (s *Store) ListMembers(ctx context.Context, orgID uuid.UUID) ([]Member, error) {
	rows, err := s.pool.Query(ctx, `SELECT m.organization_id,m.user_id,u.email,m.role,m.created_at FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY m.created_at`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Member{}
	for rows.Next() {
		var m Member
		if err := rows.Scan(&m.OrganizationID, &m.UserID, &m.Email, &m.Role, &m.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Store) RoleForUser(ctx context.Context, orgID, userID uuid.UUID) (string, error) {
	var role string
	err := s.pool.QueryRow(ctx, `SELECT role FROM organization_members WHERE organization_id=$1 AND user_id=$2`, orgID, userID).Scan(&role)
	return role, err
}

func (s *Store) SetMemberRole(ctx context.Context, orgID, actorID, userID uuid.UUID, role string) error {
	if actorID == userID {
		return ErrCannotChangeOwnRole
	}
	if !validRole(role) || role == RoleOwner {
		return fmt.Errorf("invalid member role")
	}
	current, err := s.RoleForUser(ctx, orgID, userID)
	if err != nil {
		return err
	}
	if current == RoleOwner {
		return ErrCannotChangeOwner
	}
	_, err = s.pool.Exec(ctx, `UPDATE organization_members SET role=$3 WHERE organization_id=$1 AND user_id=$2`, orgID, userID, role)
	return err
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func (s *Store) CreateInvitation(ctx context.Context, orgID, actorID uuid.UUID, role, email string) (Invitation, string, error) {
	if !validRole(role) || role == RoleOwner {
		return Invitation{}, "", fmt.Errorf("invalid invitation role")
	}
	email = normalizeEmail(email)
	if email == "" || !strings.Contains(email, "@") {
		return Invitation{}, "", ErrInvalidInviteEmail
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return Invitation{}, "", err
	}
	token := hex.EncodeToString(raw)
	sum := sha256.Sum256([]byte(token))
	var invite Invitation
	err := s.pool.QueryRow(ctx, `
		INSERT INTO organization_invitations (organization_id, role, email, token_hash, expires_at, created_by_user_id)
		VALUES ($1, $2, $3, $4, NOW() + INTERVAL '7 days', $5)
		RETURNING id, organization_id, email, role, expires_at, created_at
	`, orgID, role, email, hex.EncodeToString(sum[:]), actorID).Scan(
		&invite.ID, &invite.OrganizationID, &invite.Email, &invite.Role, &invite.ExpiresAt, &invite.CreatedAt,
	)
	if err != nil {
		return Invitation{}, "", err
	}
	return invite, token, nil
}

func (s *Store) AcceptInvitation(ctx context.Context, token string, userID uuid.UUID, userEmail string) (uuid.UUID, error) {
	sum := sha256.Sum256([]byte(token))
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	defer tx.Rollback(ctx)
	var orgID uuid.UUID
	var role, inviteEmail string
	err = tx.QueryRow(ctx, `
		SELECT organization_id, role, email
		FROM organization_invitations
		WHERE token_hash = $1 AND accepted_at IS NULL AND expires_at > NOW()
		FOR UPDATE
	`, hex.EncodeToString(sum[:])).Scan(&orgID, &role, &inviteEmail)
	if err != nil {
		return uuid.Nil, err
	}
	if normalizeEmail(inviteEmail) != normalizeEmail(userEmail) {
		return uuid.Nil, ErrInviteEmailMismatch
	}
	if _, err = tx.Exec(ctx, `
		INSERT INTO organization_members (organization_id, user_id, role)
		VALUES ($1, $2, $3)
		ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role
	`, orgID, userID, role); err != nil {
		return uuid.Nil, err
	}
	wsRole := orgRoleToWorkspaceRole(role)
	if _, err = tx.Exec(ctx, `
		INSERT INTO workspace_members (workspace_id, user_id, role)
		SELECT w.id, $2, $3
		FROM workspaces w
		WHERE w.organization_id = $1
		ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role
	`, orgID, userID, wsRole); err != nil {
		return uuid.Nil, err
	}
	if _, err = tx.Exec(ctx, `
		UPDATE organization_invitations
		SET accepted_at = NOW(), accepted_by_user_id = $2
		WHERE token_hash = $1
	`, hex.EncodeToString(sum[:]), userID); err != nil {
		return uuid.Nil, err
	}
	return orgID, tx.Commit(ctx)
}

func (s *Store) Audit(ctx context.Context, orgID *uuid.UUID, actorID *uuid.UUID, action, resource string, resourceID *uuid.UUID, reason string) error {
	return s.AuditWithInput(ctx, AuditInput{
		OrganizationID: orgID,
		ActorUserID:    actorID,
		Action:         action,
		ResourceType:   resource,
		ResourceID:     resourceID,
		Reason:         reason,
	})
}

type AuditInput struct {
	OrganizationID *uuid.UUID
	WorkspaceID    *uuid.UUID
	ActorUserID    *uuid.UUID
	Action         string
	ResourceType   string
	ResourceID     *uuid.UUID
	Reason         string
	Metadata       map[string]any
}

func (s *Store) AuditWithInput(ctx context.Context, in AuditInput) error {
	metadata := in.Metadata
	if metadata == nil {
		metadata = map[string]any{}
	}
	_, err := s.pool.Exec(ctx, `
		INSERT INTO audit_log (organization_id, workspace_id, actor_user_id, action, resource_type, resource_id, reason, metadata)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
	`, in.OrganizationID, in.WorkspaceID, in.ActorUserID, in.Action, in.ResourceType, in.ResourceID, nullIfEmpty(in.Reason), metadata)
	return err
}

// ListAudit returns a page of audit log entries for an organization, newest
// first, plus the total matching count for pagination.
func (s *Store) ListAudit(ctx context.Context, orgID uuid.UUID, f AuditFilter) ([]AuditEntry, int, error) {
	limit := f.Limit
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}
	conds := []string{"a.organization_id = $1"}
	args := []any{orgID}
	addCond := func(cond string, val any) {
		args = append(args, val)
		conds = append(conds, fmt.Sprintf(cond, len(args)))
	}
	if f.WorkspaceID != nil {
		addCond("a.workspace_id = $%d", *f.WorkspaceID)
	}
	if f.ActorUserID != nil {
		addCond("a.actor_user_id = $%d", *f.ActorUserID)
	}
	if f.ResourceID != nil {
		addCond("a.resource_id = $%d", *f.ResourceID)
	}
	if f.ResourceType != "" {
		addCond("a.resource_type = $%d", f.ResourceType)
	}
	if f.Action != "" {
		addCond("a.action = $%d", f.Action)
	}
	if f.Since != nil {
		addCond("a.created_at >= $%d", *f.Since)
	}
	if f.Until != nil {
		addCond("a.created_at <= $%d", *f.Until)
	}
	where := strings.Join(conds, " AND ")

	var total int
	countQuery := `SELECT COUNT(*) FROM audit_log a WHERE ` + where
	if err := s.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("failed to count audit log entries: %w", err)
	}

	args = append(args, limit, f.Offset)
	listQuery := fmt.Sprintf(`
		SELECT a.id, a.organization_id, a.workspace_id, a.actor_user_id, u.email,
		       a.action, a.resource_type, a.resource_id, a.reason, a.metadata, a.created_at
		FROM audit_log a
		LEFT JOIN users u ON u.id = a.actor_user_id
		WHERE %s
		ORDER BY a.created_at DESC
		LIMIT $%d OFFSET $%d
	`, where, len(args)-1, len(args))
	rows, err := s.pool.Query(ctx, listQuery, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to list audit log entries: %w", err)
	}
	defer rows.Close()
	out := []AuditEntry{}
	for rows.Next() {
		var e AuditEntry
		if err := rows.Scan(&e.ID, &e.OrganizationID, &e.WorkspaceID, &e.ActorUserID, &e.ActorEmail,
			&e.Action, &e.ResourceType, &e.ResourceID, &e.Reason, &e.Metadata, &e.CreatedAt); err != nil {
			return nil, 0, fmt.Errorf("failed to scan audit log entry: %w", err)
		}
		out = append(out, e)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}
func nullIfEmpty(v string) any {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	return strings.TrimSpace(v)
}

var (
	ErrDuplicateName       = fmt.Errorf("a workspace with that name already exists")
	ErrWorkspaceNotEmpty   = fmt.Errorf("workspace still has endpoints")
	ErrNoDefaultScope      = fmt.Errorf("user has no organization to resolve a default workspace from")
	ErrInviteEmailMismatch = fmt.Errorf("invitation is for a different email address")
	ErrInvalidInviteEmail  = fmt.Errorf("invitation email is required")
	ErrCannotChangeOwnRole     = fmt.Errorf("cannot change your own role")
	ErrCannotChangeOwner       = fmt.Errorf("cannot change the owner role; transfer ownership instead")
	ErrNotOrgMember            = fmt.Errorf("user is not a member of this organization")
	ErrAlreadyWorkspaceMember  = fmt.Errorf("user is already a member of this workspace")
	ErrCannotRemoveSelf        = fmt.Errorf("cannot remove yourself from the workspace")
	ErrProtectedWorkspaceMember = fmt.Errorf("cannot remove organization owner or admin from workspace")
)

func validName(s string, maxLen int) error {
	s = strings.TrimSpace(s)
	if s == "" {
		return fmt.Errorf("name must not be empty")
	}
	if len(s) > maxLen {
		return fmt.Errorf("name too long")
	}
	return nil
}

func (s *Store) ResolveDefaultWorkspace(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	var workspaceID uuid.UUID
	err := s.pool.QueryRow(ctx, `
		SELECT w.id
		FROM organization_members m
		JOIN workspaces w ON w.organization_id = m.organization_id
		WHERE m.user_id = $1
		ORDER BY m.created_at ASC, w.created_at ASC
		LIMIT 1
	`, userID).Scan(&workspaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, ErrNoDefaultScope
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("failed to resolve default workspace: %w", err)
	}
	return workspaceID, nil
}

func (s *Store) WorkspaceBelongsToUser(ctx context.Context, workspaceID, userID uuid.UUID) (orgID uuid.UUID, role string, err error) {
	var orgRole string
	err = s.pool.QueryRow(ctx, `
		SELECT w.organization_id, m.role
		FROM workspaces w
		JOIN organization_members m ON m.organization_id = w.organization_id AND m.user_id = $2
		WHERE w.id = $1
	`, workspaceID, userID).Scan(&orgID, &orgRole)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, "", fmt.Errorf("workspace not found or access denied")
		}
		return uuid.Nil, "", fmt.Errorf("failed to check workspace membership: %w", err)
	}
	if orgRole == RoleOwner {
		return orgID, RoleOwner, nil
	}
	if orgRole == RoleAdmin {
		return orgID, RoleAdmin, nil
	}
	err = s.pool.QueryRow(ctx, `
		SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2
	`, workspaceID, userID).Scan(&role)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, "", fmt.Errorf("workspace not found or access denied")
		}
		return uuid.Nil, "", fmt.Errorf("failed to check workspace membership: %w", err)
	}
	return orgID, role, nil
}

func (s *Store) ListWorkspaceMembers(ctx context.Context, workspaceID uuid.UUID) ([]WorkspaceMember, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT wm.workspace_id, wm.user_id, u.email, wm.role, wm.created_at
		FROM workspace_members wm
		JOIN users u ON u.id = wm.user_id
		WHERE wm.workspace_id = $1
		ORDER BY wm.created_at
	`, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list workspace members: %w", err)
	}
	defer rows.Close()
	out := []WorkspaceMember{}
	for rows.Next() {
		var m WorkspaceMember
		if err := rows.Scan(&m.WorkspaceID, &m.UserID, &m.Email, &m.Role, &m.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Store) AddWorkspaceMember(ctx context.Context, workspaceID, userID uuid.UUID, role string) (WorkspaceMember, error) {
	if !validWorkspaceRole(role) {
		return WorkspaceMember{}, fmt.Errorf("invalid workspace member role")
	}
	ws, err := s.GetWorkspace(ctx, workspaceID)
	if err != nil {
		return WorkspaceMember{}, err
	}
	var exists bool
	if err := s.pool.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id = $2)
	`, ws.OrganizationID, userID).Scan(&exists); err != nil {
		return WorkspaceMember{}, err
	}
	if !exists {
		return WorkspaceMember{}, ErrNotOrgMember
	}
	var m WorkspaceMember
	err = s.pool.QueryRow(ctx, `
		INSERT INTO workspace_members (workspace_id, user_id, role)
		VALUES ($1, $2, $3)
		RETURNING workspace_id, user_id, role, created_at
	`, workspaceID, userID, role).Scan(&m.WorkspaceID, &m.UserID, &m.Role, &m.CreatedAt)
	if err != nil {
		if isUniqueViolation(err) {
			return WorkspaceMember{}, ErrAlreadyWorkspaceMember
		}
		return WorkspaceMember{}, fmt.Errorf("failed to add workspace member: %w", err)
	}
	if err := s.pool.QueryRow(ctx, `SELECT email FROM users WHERE id = $1`, userID).Scan(&m.Email); err != nil {
		return WorkspaceMember{}, fmt.Errorf("failed to load workspace member email: %w", err)
	}
	return m, nil
}

func (s *Store) SetWorkspaceMemberRole(ctx context.Context, workspaceID, actorID, userID uuid.UUID, role string) error {
	if actorID == userID {
		return ErrCannotChangeOwnRole
	}
	if !validWorkspaceRole(role) {
		return fmt.Errorf("invalid workspace member role")
	}
	orgRole, err := s.effectiveWorkspaceManageRole(ctx, workspaceID, actorID)
	if err != nil {
		return err
	}
	if orgRole != RoleOwner && orgRole != RoleAdmin {
		return fmt.Errorf("forbidden")
	}
	targetOrgRole, err := s.orgRoleForWorkspace(ctx, workspaceID, userID)
	if err != nil {
		return err
	}
	if targetOrgRole == RoleOwner || targetOrgRole == RoleAdmin {
		return ErrProtectedWorkspaceMember
	}
	tag, err := s.pool.Exec(ctx, `
		UPDATE workspace_members SET role = $3 WHERE workspace_id = $1 AND user_id = $2
	`, workspaceID, userID, role)
	if err != nil {
		return fmt.Errorf("failed to set workspace member role: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("workspace member not found")
	}
	return nil
}

func (s *Store) RemoveWorkspaceMember(ctx context.Context, workspaceID, actorID, userID uuid.UUID) error {
	if actorID == userID {
		return ErrCannotRemoveSelf
	}
	orgRole, err := s.effectiveWorkspaceManageRole(ctx, workspaceID, actorID)
	if err != nil {
		return err
	}
	if orgRole != RoleOwner && orgRole != RoleAdmin {
		return fmt.Errorf("forbidden")
	}
	targetOrgRole, err := s.orgRoleForWorkspace(ctx, workspaceID, userID)
	if err != nil {
		return err
	}
	if targetOrgRole == RoleOwner || targetOrgRole == RoleAdmin {
		return ErrProtectedWorkspaceMember
	}
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2
	`, workspaceID, userID)
	if err != nil {
		return fmt.Errorf("failed to remove workspace member: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("workspace member not found")
	}
	return nil
}

func (s *Store) orgRoleForWorkspace(ctx context.Context, workspaceID, userID uuid.UUID) (string, error) {
	var orgRole string
	err := s.pool.QueryRow(ctx, `
		SELECT m.role
		FROM workspaces w
		JOIN organization_members m ON m.organization_id = w.organization_id AND m.user_id = $2
		WHERE w.id = $1
	`, workspaceID, userID).Scan(&orgRole)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotOrgMember
	}
	if err != nil {
		return "", fmt.Errorf("failed to resolve organization role: %w", err)
	}
	return orgRole, nil
}

func (s *Store) effectiveWorkspaceManageRole(ctx context.Context, workspaceID, userID uuid.UUID) (string, error) {
	orgRole, err := s.orgRoleForWorkspace(ctx, workspaceID, userID)
	if err != nil {
		return "", err
	}
	if orgRole == RoleOwner || orgRole == RoleAdmin {
		return orgRole, nil
	}
	var wsRole string
	err = s.pool.QueryRow(ctx, `
		SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2
	`, workspaceID, userID).Scan(&wsRole)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", fmt.Errorf("workspace not found or access denied")
	}
	if err != nil {
		return "", fmt.Errorf("failed to resolve workspace role: %w", err)
	}
	return wsRole, nil
}

func (s *Store) GetWorkspace(ctx context.Context, workspaceID uuid.UUID) (Workspace, error) {
	var w Workspace
	err := s.pool.QueryRow(ctx, `
		SELECT id, organization_id, name, retention_hours, created_at FROM workspaces WHERE id = $1
	`, workspaceID).Scan(&w.ID, &w.OrganizationID, &w.Name, &w.RetentionHours, &w.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Workspace{}, fmt.Errorf("workspace not found")
	}
	if err != nil {
		return Workspace{}, fmt.Errorf("failed to get workspace: %w", err)
	}
	return w, nil
}

func (s *Store) CreateWorkspace(ctx context.Context, orgID uuid.UUID, name string) (Workspace, error) {
	if err := validName(name, 255); err != nil {
		return Workspace{}, err
	}
	var w Workspace
	err := s.pool.QueryRow(ctx, `
		INSERT INTO workspaces (organization_id, name) VALUES ($1, $2)
		RETURNING id, organization_id, name, retention_hours, created_at
	`, orgID, strings.TrimSpace(name)).Scan(&w.ID, &w.OrganizationID, &w.Name, &w.RetentionHours, &w.CreatedAt)
	if err != nil {
		if isUniqueViolation(err) {
			return Workspace{}, ErrDuplicateName
		}
		return Workspace{}, fmt.Errorf("failed to create workspace: %w", err)
	}
	if err := s.seedWorkspaceMembersFromOrg(ctx, w.ID, orgID); err != nil {
		return Workspace{}, err
	}
	return w, nil
}

func (s *Store) ListWorkspacesForUser(ctx context.Context, orgID, userID uuid.UUID) ([]Workspace, error) {
	orgRole, err := s.RoleForUser(ctx, orgID, userID)
	if err != nil {
		return nil, err
	}
	if orgRole == RoleOwner || orgRole == RoleAdmin {
		return s.ListWorkspaces(ctx, orgID)
	}
	rows, err := s.pool.Query(ctx, `
		SELECT w.id, w.organization_id, w.name, w.retention_hours, w.created_at
		FROM workspaces w
		JOIN workspace_members m ON m.workspace_id = w.id AND m.user_id = $2
		WHERE w.organization_id = $1
		ORDER BY w.created_at ASC
	`, orgID, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to list workspaces for user: %w", err)
	}
	defer rows.Close()
	out := []Workspace{}
	for rows.Next() {
		var w Workspace
		if err := rows.Scan(&w.ID, &w.OrganizationID, &w.Name, &w.RetentionHours, &w.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

func (s *Store) ListWorkspaces(ctx context.Context, orgID uuid.UUID) ([]Workspace, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, organization_id, name, retention_hours, created_at
		FROM workspaces WHERE organization_id = $1 ORDER BY created_at ASC
	`, orgID)
	if err != nil {
		return nil, fmt.Errorf("failed to list workspaces: %w", err)
	}
	defer rows.Close()
	out := []Workspace{}
	for rows.Next() {
		var w Workspace
		if err := rows.Scan(&w.ID, &w.OrganizationID, &w.Name, &w.RetentionHours, &w.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

type UpdateWorkspaceInput struct {
	Name           *string
	RetentionHours *int
	ClearRetention bool
}

func (s *Store) UpdateWorkspace(ctx context.Context, workspaceID uuid.UUID, in UpdateWorkspaceInput) (Workspace, error) {
	w, err := s.GetWorkspace(ctx, workspaceID)
	if err != nil {
		return Workspace{}, err
	}
	if in.Name != nil {
		if err := validName(*in.Name, 255); err != nil {
			return Workspace{}, err
		}
		w.Name = strings.TrimSpace(*in.Name)
	}
	if in.ClearRetention {
		w.RetentionHours = nil
	} else if in.RetentionHours != nil {
		w.RetentionHours = in.RetentionHours
	}
	_, err = s.pool.Exec(ctx, `UPDATE workspaces SET name = $2, retention_hours = $3 WHERE id = $1`, w.ID, w.Name, w.RetentionHours)
	if err != nil {
		if isUniqueViolation(err) {
			return Workspace{}, ErrDuplicateName
		}
		return Workspace{}, fmt.Errorf("failed to update workspace: %w", err)
	}
	return w, nil
}

// DeleteWorkspace refuses to delete an organization's last workspace, or a
// workspace that still has endpoints assigned to it.
func (s *Store) DeleteWorkspace(ctx context.Context, workspaceID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var orgID uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT organization_id FROM workspaces WHERE id = $1 FOR UPDATE`, workspaceID).Scan(&orgID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("workspace not found")
		}
		return err
	}
	var workspaceCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM workspaces WHERE organization_id = $1`, orgID).Scan(&workspaceCount); err != nil {
		return err
	}
	if workspaceCount <= 1 {
		return fmt.Errorf("cannot delete an organization's last workspace")
	}
	var endpointCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM webhook_endpoints WHERE workspace_id = $1`, workspaceID).Scan(&endpointCount); err != nil {
		return err
	}
	if endpointCount > 0 {
		return ErrWorkspaceNotEmpty
	}
	if _, err := tx.Exec(ctx, `DELETE FROM workspaces WHERE id = $1`, workspaceID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func validScope(scope string) bool {
	switch scope {
	case ScopeEndpointsRead, ScopeEndpointsWrite, ScopeEventsRead, ScopeEventsWrite:
		return true
	default:
		return false
	}
}

// CreateAPIToken generates a new workspace-scoped API token. The raw token is
// returned exactly once; only its sha256 hash is persisted.
func (s *Store) CreateAPIToken(ctx context.Context, workspaceID, actorID uuid.UUID, name string, scopes []string, endpointIDs []uuid.UUID) (APIToken, string, error) {
	if err := validName(name, 255); err != nil {
		return APIToken{}, "", err
	}
	for _, sc := range scopes {
		if !validScope(sc) {
			return APIToken{}, "", fmt.Errorf("invalid scope %q", sc)
		}
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return APIToken{}, "", err
	}
	token := apiTokenPrefix + hex.EncodeToString(raw)
	sum := sha256.Sum256([]byte(token))
	if endpointIDs == nil {
		endpointIDs = []uuid.UUID{}
	}
	var t APIToken
	err := s.pool.QueryRow(ctx, `
		INSERT INTO workspace_api_tokens (workspace_id, name, token_hash, scopes, endpoint_ids, created_by_user_id)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, workspace_id, name, scopes, endpoint_ids, created_by_user_id, last_used_at, revoked_at, created_at
	`, workspaceID, strings.TrimSpace(name), hex.EncodeToString(sum[:]), scopes, endpointIDs, actorID).Scan(
		&t.ID, &t.WorkspaceID, &t.Name, &t.Scopes, &t.EndpointIDs, &t.CreatedByUserID, &t.LastUsedAt, &t.RevokedAt, &t.CreatedAt,
	)
	if err != nil {
		return APIToken{}, "", fmt.Errorf("failed to create workspace api token: %w", err)
	}
	return t, token, nil
}

func (s *Store) ListAPITokens(ctx context.Context, workspaceID uuid.UUID) ([]APIToken, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, workspace_id, name, scopes, endpoint_ids, created_by_user_id, last_used_at, revoked_at, created_at
		FROM workspace_api_tokens WHERE workspace_id = $1 ORDER BY created_at DESC
	`, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list workspace api tokens: %w", err)
	}
	defer rows.Close()
	out := []APIToken{}
	for rows.Next() {
		var t APIToken
		if err := rows.Scan(&t.ID, &t.WorkspaceID, &t.Name, &t.Scopes, &t.EndpointIDs, &t.CreatedByUserID, &t.LastUsedAt, &t.RevokedAt, &t.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// WorkspaceIDForAPIToken returns the workspace id an API token belongs to.
func (s *Store) WorkspaceIDForAPIToken(ctx context.Context, tokenID uuid.UUID) (uuid.UUID, error) {
	var workspaceID uuid.UUID
	err := s.pool.QueryRow(ctx, `SELECT workspace_id FROM workspace_api_tokens WHERE id = $1`, tokenID).Scan(&workspaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, fmt.Errorf("token not found")
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("failed to resolve token workspace: %w", err)
	}
	return workspaceID, nil
}

func (s *Store) RevokeAPIToken(ctx context.Context, tokenID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `UPDATE workspace_api_tokens SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`, tokenID)
	if err != nil {
		return fmt.Errorf("failed to revoke workspace api token: %w", err)
	}
	return nil
}

// ValidateAPIToken resolves a raw token to its workspace/org/scopes, only if
// it has not been revoked and its workspace's organization is active.
func (s *Store) ValidateAPIToken(ctx context.Context, raw string) (TokenContext, error) {
	sum := sha256.Sum256([]byte(raw))
	var tc TokenContext
	err := s.pool.QueryRow(ctx, `
		SELECT t.id, t.workspace_id, w.organization_id, t.scopes, t.endpoint_ids
		FROM workspace_api_tokens t
		JOIN workspaces w ON w.id = t.workspace_id
		JOIN organizations o ON o.id = w.organization_id
		WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND o.is_active
	`, hex.EncodeToString(sum[:])).Scan(&tc.TokenID, &tc.WorkspaceID, &tc.OrganizationID, &tc.Scopes, &tc.EndpointIDs)
	if errors.Is(err, pgx.ErrNoRows) {
		return TokenContext{}, fmt.Errorf("invalid or revoked token")
	}
	if err != nil {
		return TokenContext{}, fmt.Errorf("failed to validate workspace api token: %w", err)
	}
	tokenID := tc.TokenID
	go func(id uuid.UUID) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_, _ = s.pool.Exec(bgCtx, `
			UPDATE workspace_api_tokens
			SET last_used_at = NOW()
			WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '1 minute')
		`, id)
	}(tokenID)
	return tc, nil
}

// GetOrganization returns an organization by id.
func (s *Store) GetOrganization(ctx context.Context, orgID uuid.UUID) (Organization, error) {
	var o Organization
	err := s.pool.QueryRow(ctx, `SELECT id, name, is_active, created_at FROM organizations WHERE id = $1`, orgID).Scan(&o.ID, &o.Name, &o.IsActive, &o.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Organization{}, fmt.Errorf("organization not found")
	}
	if err != nil {
		return Organization{}, fmt.Errorf("failed to get organization: %w", err)
	}
	return o, nil
}

func (s *Store) SetOrganizationActive(ctx context.Context, orgID uuid.UUID, active bool) error {
	tag, err := s.pool.Exec(ctx, `UPDATE organizations SET is_active = $2 WHERE id = $1`, orgID, active)
	if err != nil {
		return fmt.Errorf("failed to set organization active state: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("organization not found")
	}
	return nil
}

// TransferOwnership moves the owner role from fromUserID to toUserID within a
// single transaction, demoting the previous owner to admin. toUserID must
// already be a member of the organization.
func (s *Store) TransferOwnership(ctx context.Context, orgID, fromUserID, toUserID uuid.UUID) error {
	if fromUserID == toUserID {
		return fmt.Errorf("cannot transfer ownership to the current owner")
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if fromUserID == uuid.Nil {
		if err := tx.QueryRow(ctx, `
			SELECT user_id FROM organization_members WHERE organization_id = $1 AND role = $2 FOR UPDATE
		`, orgID, RoleOwner).Scan(&fromUserID); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return fmt.Errorf("current owner not found for this organization")
			}
			return err
		}
	} else {
		var currentRole string
		if err := tx.QueryRow(ctx, `
			SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2 FOR UPDATE
		`, orgID, fromUserID).Scan(&currentRole); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return fmt.Errorf("current owner is not a member of this organization")
			}
			return err
		}
		if currentRole != RoleOwner {
			return fmt.Errorf("fromUserID is not the current owner")
		}
	}
	var targetExists bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id = $2)
	`, orgID, toUserID).Scan(&targetExists); err != nil {
		return err
	}
	if !targetExists {
		return fmt.Errorf("target user is not a member of this organization")
	}
	if _, err := tx.Exec(ctx, `
		UPDATE organization_members SET role = $3 WHERE organization_id = $1 AND user_id = $2
	`, orgID, fromUserID, RoleAdmin); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE organization_members SET role = $3 WHERE organization_id = $1 AND user_id = $2
	`, orgID, toUserID, RoleOwner); err != nil {
		return err
	}
	var ownerCount int
	if err := tx.QueryRow(ctx, `
		SELECT COUNT(*) FROM organization_members WHERE organization_id = $1 AND role = $2
	`, orgID, RoleOwner).Scan(&ownerCount); err != nil {
		return err
	}
	if ownerCount != 1 {
		return fmt.Errorf("ownership transfer would leave %d owners, expected exactly 1", ownerCount)
	}
	return tx.Commit(ctx)
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "23505"
	}
	return false
}

