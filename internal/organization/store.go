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
type Environment struct {
	ID          uuid.UUID `json:"id"`
	WorkspaceID uuid.UUID `json:"workspace_id"`
	Name        string    `json:"name"`
	CreatedAt   time.Time `json:"created_at"`
}
type Member struct {
	OrganizationID uuid.UUID `json:"organization_id"`
	UserID         uuid.UUID `json:"user_id"`
	Email          string    `json:"email"`
	Role           string    `json:"role"`
	CreatedAt      time.Time `json:"created_at"`
}
type Invitation struct {
	ID             uuid.UUID `json:"id"`
	OrganizationID uuid.UUID `json:"organization_id"`
	Role           string    `json:"role"`
	ExpiresAt      time.Time `json:"expires_at"`
	CreatedAt      time.Time `json:"created_at"`
}

type Store struct{ pool *pgxpool.Pool }

func NewStore(pool *pgxpool.Pool) *Store { return &Store{pool: pool} }

func validRole(role string) bool {
	return role == RoleOwner || role == RoleAdmin || role == RoleDeveloper || role == RoleViewer
}

func (s *Store) ProvisionPersonal(ctx context.Context, userID uuid.UUID, email string) (Organization, Workspace, Environment, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Organization{}, Workspace{}, Environment{}, err
	}
	defer tx.Rollback(ctx)
	name := strings.TrimSpace(email) + "'s Organization"
	var org Organization
	err = tx.QueryRow(ctx, `INSERT INTO organizations (name) VALUES ($1) RETURNING id, name, is_active, created_at`, name).Scan(&org.ID, &org.Name, &org.IsActive, &org.CreatedAt)
	if err != nil {
		return Organization{}, Workspace{}, Environment{}, fmt.Errorf("create personal organization: %w", err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3)`, org.ID, userID, RoleOwner); err != nil {
		return Organization{}, Workspace{}, Environment{}, err
	}
	var workspace Workspace
	err = tx.QueryRow(ctx, `INSERT INTO workspaces (organization_id, name) VALUES ($1, 'Default') RETURNING id, organization_id, name, retention_hours, created_at`, org.ID).Scan(&workspace.ID, &workspace.OrganizationID, &workspace.Name, &workspace.RetentionHours, &workspace.CreatedAt)
	if err != nil {
		return Organization{}, Workspace{}, Environment{}, err
	}
	var environment Environment
	err = tx.QueryRow(ctx, `INSERT INTO environments (workspace_id, name) VALUES ($1, 'Development') RETURNING id, workspace_id, name, created_at`, workspace.ID).Scan(&environment.ID, &environment.WorkspaceID, &environment.Name, &environment.CreatedAt)
	if err != nil {
		return Organization{}, Workspace{}, Environment{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return Organization{}, Workspace{}, Environment{}, err
	}
	return org, workspace, environment, nil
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

func (s *Store) SetMemberRole(ctx context.Context, orgID, userID uuid.UUID, role string) error {
	if !validRole(role) || role == RoleOwner {
		return fmt.Errorf("invalid member role")
	}
	_, err := s.pool.Exec(ctx, `UPDATE organization_members SET role=$3 WHERE organization_id=$1 AND user_id=$2`, orgID, userID, role)
	return err
}

func (s *Store) CreateInvitation(ctx context.Context, orgID, actorID uuid.UUID, role string) (Invitation, string, error) {
	if !validRole(role) || role == RoleOwner {
		return Invitation{}, "", fmt.Errorf("invalid invitation role")
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return Invitation{}, "", err
	}
	token := hex.EncodeToString(raw)
	sum := sha256.Sum256([]byte(token))
	var invite Invitation
	err := s.pool.QueryRow(ctx, `INSERT INTO organization_invitations (organization_id,role,token_hash,expires_at,created_by_user_id) VALUES ($1,$2,$3,NOW()+INTERVAL '7 days',$4) RETURNING id,organization_id,role,expires_at,created_at`, orgID, role, hex.EncodeToString(sum[:]), actorID).Scan(&invite.ID, &invite.OrganizationID, &invite.Role, &invite.ExpiresAt, &invite.CreatedAt)
	if err != nil {
		return Invitation{}, "", err
	}
	return invite, token, nil
}

func (s *Store) AcceptInvitation(ctx context.Context, token string, userID uuid.UUID) (uuid.UUID, error) {
	sum := sha256.Sum256([]byte(token))
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	defer tx.Rollback(ctx)
	var orgID uuid.UUID
	var role string
	err = tx.QueryRow(ctx, `SELECT organization_id,role FROM organization_invitations WHERE token_hash=$1 AND accepted_at IS NULL AND expires_at>NOW() FOR UPDATE`, hex.EncodeToString(sum[:])).Scan(&orgID, &role)
	if err != nil {
		return uuid.Nil, err
	}
	if _, err = tx.Exec(ctx, `INSERT INTO organization_members (organization_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (organization_id,user_id) DO UPDATE SET role=EXCLUDED.role`, orgID, userID, role); err != nil {
		return uuid.Nil, err
	}
	if _, err = tx.Exec(ctx, `UPDATE organization_invitations SET accepted_at=NOW(),accepted_by_user_id=$2 WHERE token_hash=$1`, hex.EncodeToString(sum[:]), userID); err != nil {
		return uuid.Nil, err
	}
	return orgID, tx.Commit(ctx)
}

func (s *Store) Audit(ctx context.Context, orgID *uuid.UUID, actorID *uuid.UUID, action, resource string, resourceID *uuid.UUID, reason string) error {
	_, err := s.pool.Exec(ctx, `INSERT INTO audit_log (organization_id,actor_user_id,action,resource_type,resource_id,reason) VALUES ($1,$2,$3,$4,$5,$6)`, orgID, actorID, action, resource, resourceID, nullIfEmpty(reason))
	return err
}
func nullIfEmpty(v string) any {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	return strings.TrimSpace(v)
}

var (
	ErrDuplicateName     = fmt.Errorf("a workspace or environment with that name already exists")
	ErrWorkspaceNotEmpty = fmt.Errorf("workspace still has endpoints")
	ErrNoDefaultScope    = fmt.Errorf("user has no organization to resolve a default scope from")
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

// ResolveDefaultScope picks the user's oldest organization, its oldest
// workspace, and that workspace's oldest environment, so newly created
// endpoints land somewhere sensible without the caller specifying a scope.
func (s *Store) ResolveDefaultScope(ctx context.Context, userID uuid.UUID) (workspaceID, environmentID uuid.UUID, err error) {
	err = s.pool.QueryRow(ctx, `
		SELECT w.id, e.id
		FROM organization_members m
		JOIN workspaces w ON w.organization_id = m.organization_id
		JOIN environments e ON e.workspace_id = w.id
		WHERE m.user_id = $1
		ORDER BY m.created_at ASC, w.created_at ASC, e.created_at ASC
		LIMIT 1
	`, userID).Scan(&workspaceID, &environmentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, uuid.Nil, ErrNoDefaultScope
	}
	if err != nil {
		return uuid.Nil, uuid.Nil, fmt.Errorf("failed to resolve default scope: %w", err)
	}
	return workspaceID, environmentID, nil
}

// WorkspaceBelongsToUser returns the workspace's organization id and the
// user's role in that organization, or an error if the user is not a member.
func (s *Store) WorkspaceBelongsToUser(ctx context.Context, workspaceID, userID uuid.UUID) (orgID uuid.UUID, role string, err error) {
	err = s.pool.QueryRow(ctx, `
		SELECT w.organization_id, m.role
		FROM workspaces w
		JOIN organization_members m ON m.organization_id = w.organization_id
		WHERE w.id = $1 AND m.user_id = $2
	`, workspaceID, userID).Scan(&orgID, &role)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, "", fmt.Errorf("workspace not found or access denied")
		}
		return uuid.Nil, "", fmt.Errorf("failed to check workspace membership: %w", err)
	}
	return orgID, role, nil
}

// EnvironmentBelongsToWorkspace reports whether the given environment is
// part of the given workspace.
func (s *Store) EnvironmentBelongsToWorkspace(ctx context.Context, environmentID, workspaceID uuid.UUID) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM environments WHERE id = $1 AND workspace_id = $2)
	`, environmentID, workspaceID).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("failed to check environment membership: %w", err)
	}
	return exists, nil
}

// WorkspaceIDForEnvironment returns the workspace id an environment belongs to.
func (s *Store) WorkspaceIDForEnvironment(ctx context.Context, environmentID uuid.UUID) (uuid.UUID, error) {
	var workspaceID uuid.UUID
	err := s.pool.QueryRow(ctx, `SELECT workspace_id FROM environments WHERE id = $1`, environmentID).Scan(&workspaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, fmt.Errorf("environment not found")
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("failed to resolve environment workspace: %w", err)
	}
	return workspaceID, nil
}

// GetWorkspace returns a workspace by id.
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

// CreateWorkspace creates a workspace within an organization along with a
// default "Development" environment, in a single transaction.
func (s *Store) CreateWorkspace(ctx context.Context, orgID uuid.UUID, name string) (Workspace, error) {
	if err := validName(name, 255); err != nil {
		return Workspace{}, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Workspace{}, err
	}
	defer tx.Rollback(ctx)
	var w Workspace
	err = tx.QueryRow(ctx, `
		INSERT INTO workspaces (organization_id, name) VALUES ($1, $2)
		RETURNING id, organization_id, name, retention_hours, created_at
	`, orgID, strings.TrimSpace(name)).Scan(&w.ID, &w.OrganizationID, &w.Name, &w.RetentionHours, &w.CreatedAt)
	if err != nil {
		if isUniqueViolation(err) {
			return Workspace{}, ErrDuplicateName
		}
		return Workspace{}, fmt.Errorf("failed to create workspace: %w", err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO environments (workspace_id, name) VALUES ($1, 'Development')`, w.ID); err != nil {
		return Workspace{}, fmt.Errorf("failed to create default environment: %w", err)
	}
	if err = tx.Commit(ctx); err != nil {
		return Workspace{}, err
	}
	return w, nil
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

func (s *Store) CreateEnvironment(ctx context.Context, workspaceID uuid.UUID, name string) (Environment, error) {
	if err := validName(name, 64); err != nil {
		return Environment{}, err
	}
	var env Environment
	err := s.pool.QueryRow(ctx, `
		INSERT INTO environments (workspace_id, name) VALUES ($1, $2)
		RETURNING id, workspace_id, name, created_at
	`, workspaceID, strings.TrimSpace(name)).Scan(&env.ID, &env.WorkspaceID, &env.Name, &env.CreatedAt)
	if err != nil {
		if isUniqueViolation(err) {
			return Environment{}, ErrDuplicateName
		}
		return Environment{}, fmt.Errorf("failed to create environment: %w", err)
	}
	return env, nil
}

func (s *Store) ListEnvironments(ctx context.Context, workspaceID uuid.UUID) ([]Environment, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, workspace_id, name, created_at FROM environments
		WHERE workspace_id = $1 ORDER BY created_at ASC
	`, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list environments: %w", err)
	}
	defer rows.Close()
	out := []Environment{}
	for rows.Next() {
		var env Environment
		if err := rows.Scan(&env.ID, &env.WorkspaceID, &env.Name, &env.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, env)
	}
	return out, rows.Err()
}

// DeleteEnvironment refuses to delete a workspace's last environment, or one
// that still has endpoints assigned to it.
func (s *Store) DeleteEnvironment(ctx context.Context, environmentID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var workspaceID uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT workspace_id FROM environments WHERE id = $1 FOR UPDATE`, environmentID).Scan(&workspaceID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("environment not found")
		}
		return err
	}
	var envCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM environments WHERE workspace_id = $1`, workspaceID).Scan(&envCount); err != nil {
		return err
	}
	if envCount <= 1 {
		return fmt.Errorf("cannot delete a workspace's last environment")
	}
	var endpointCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM webhook_endpoints WHERE environment_id = $1`, environmentID).Scan(&endpointCount); err != nil {
		return err
	}
	if endpointCount > 0 {
		return ErrWorkspaceNotEmpty
	}
	if _, err := tx.Exec(ctx, `DELETE FROM environments WHERE id = $1`, environmentID); err != nil {
		return err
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

var _ = pgx.ErrNoRows
