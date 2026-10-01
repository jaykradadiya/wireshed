package testutil

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/wireshed/wireshed/internal/database"
)

func Open(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		dsn = os.Getenv("DATABASE_URL")
	}
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL or DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := database.Open(ctx, dsn, 5)
	if err != nil {
		t.Fatalf("failed to open test database: %v", err)
	}
	t.Cleanup(pool.Close)
	migrationsDir := migrationsPath()
	if err := database.Migrate(ctx, pool, migrationsDir); err != nil {
		t.Fatalf("failed to migrate test database: %v", err)
	}
	return pool
}

func Reset(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	ctx := context.Background()
	_, err := pool.Exec(ctx, `
		TRUNCATE
			event_attempts, webhook_events, webhook_endpoints,
			audit_log, workspace_api_tokens, organization_invitations, organization_members,
			environments, workspaces, organizations,
			users, system_configs
		RESTART IDENTITY CASCADE
	`)
	if err != nil {
		t.Fatalf("failed to truncate tables: %v", err)
	}
}

// SeedWorkspace creates an organization, a workspace, and a Development
// environment directly via SQL, returning their IDs. Useful for tests that
// need a workspace fixture without going through the signup/provisioning flow.
func SeedWorkspace(t *testing.T, pool *pgxpool.Pool) (orgID, workspaceID, environmentID uuid.UUID) {
	t.Helper()
	ctx := context.Background()
	if err := pool.QueryRow(ctx,
		`INSERT INTO organizations (name) VALUES ($1) RETURNING id`,
		"Test Org "+uuid.NewString(),
	).Scan(&orgID); err != nil {
		t.Fatalf("failed to seed organization: %v", err)
	}
	if err := pool.QueryRow(ctx,
		`INSERT INTO workspaces (organization_id, name) VALUES ($1, 'Default') RETURNING id`,
		orgID,
	).Scan(&workspaceID); err != nil {
		t.Fatalf("failed to seed workspace: %v", err)
	}
	if err := pool.QueryRow(ctx,
		`INSERT INTO environments (workspace_id, name) VALUES ($1, 'Development') RETURNING id`,
		workspaceID,
	).Scan(&environmentID); err != nil {
		t.Fatalf("failed to seed environment: %v", err)
	}
	return orgID, workspaceID, environmentID
}

// SeedUser inserts a minimal user row directly via SQL, returning its id.
// Useful for tests exercising organization/audit/token code that has FK
// references to users without going through the full signup flow.
func SeedUser(t *testing.T, pool *pgxpool.Pool) uuid.UUID {
	t.Helper()
	ctx := context.Background()
	var userID uuid.UUID
	email := "user-" + uuid.NewString() + "@example.com"
	if err := pool.QueryRow(ctx, `
		INSERT INTO users (email, password_hash, role, is_active) VALUES ($1, 'x', 'user', true)
		RETURNING id
	`, email).Scan(&userID); err != nil {
		t.Fatalf("failed to seed user: %v", err)
	}
	return userID
}

// SetRateWindow seeds (or overwrites) an endpoint's rate-limit window for a
// specific minute bucket, letting rate-limit tests avoid racing the clock.
func SetRateWindow(t *testing.T, pool *pgxpool.Pool, endpointID uuid.UUID, startedAt time.Time, count int) {
	t.Helper()
	ctx := context.Background()
	_, err := pool.Exec(ctx, `
		INSERT INTO endpoint_rate_windows (endpoint_id, window_started_at, request_count)
		VALUES ($1, date_trunc('minute', $2), $3)
		ON CONFLICT (endpoint_id, window_started_at) DO UPDATE SET request_count = EXCLUDED.request_count
	`, endpointID, startedAt, count)
	if err != nil {
		t.Fatalf("failed to seed rate window: %v", err)
	}
}

func migrationsPath() string {
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		return "migrations"
	}
	return filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", "migrations"))
}
