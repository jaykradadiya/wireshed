package auth_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/auth"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestAuthLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := auth.NewStore(pool, "test-secret-key-1234567890")
	ctx := context.Background()

	u, err := store.CreateUser(ctx, "admin@wireshed.dev", "supersecret123", auth.RoleSuperAdmin)
	if err != nil {
		t.Fatalf("failed to create admin: %v", err)
	}
	if u.Role != auth.RoleSuperAdmin {
		t.Fatalf("expected role %s, got %s", auth.RoleSuperAdmin, u.Role)
	}

	_, err = store.CreateUser(ctx, "secondadmin@wireshed.dev", "anotherpass123", auth.RoleSuperAdmin)
	if err != auth.ErrSuperAdminExists {
		t.Fatalf("expected ErrSuperAdminExists, got %v", err)
	}

	adminCount, err := store.CountSuperAdmins(ctx)
	if err != nil || adminCount != 1 {
		t.Fatalf("expected 1 super admin, got %d, err: %v", adminCount, err)
	}

	_, err = store.CreateUser(ctx, "admin@wireshed.dev", "anotherpass", auth.RoleUser)
	if err != auth.ErrDuplicateEmail {
		t.Fatalf("expected ErrDuplicateEmail, got %v", err)
	}

	authUser, token, err := store.Authenticate(ctx, "admin@wireshed.dev", "supersecret123")
	if err != nil {
		t.Fatalf("failed to authenticate: %v", err)
	}
	if authUser.ID != u.ID || token == "" {
		t.Fatalf("auth returned invalid user or empty token")
	}

	claims, err := store.ParseToken(token)
	if err != nil {
		t.Fatalf("failed to parse token: %v", err)
	}
	if claims.UserID != u.ID || claims.Role != auth.RoleSuperAdmin || claims.IsImpersonated {
		t.Fatalf("invalid claims: %+v", claims)
	}

	_, _, err = store.Authenticate(ctx, "admin@wireshed.dev", "wrongpass")
	if err != auth.ErrInvalidAuth {
		t.Fatalf("expected ErrInvalidAuth, got %v", err)
	}

	devUser, err := store.CreateUser(ctx, "dev@wireshed.dev", "password123", auth.RoleUser)
	if err != nil {
		t.Fatalf("failed to create dev user: %v", err)
	}

	target, impToken, err := store.Impersonate(ctx, u.ID, devUser.ID)
	if err != nil {
		t.Fatalf("impersonation failed: %v", err)
	}
	if target.ID != devUser.ID {
		t.Fatalf("expected target id %s, got %s", devUser.ID, target.ID)
	}

	impClaims, err := store.ParseToken(impToken)
	if err != nil {
		t.Fatalf("failed to parse impersonation token: %v", err)
	}
	if !impClaims.IsImpersonated || impClaims.OriginalAdmin != u.ID || impClaims.UserID != devUser.ID {
		t.Fatalf("impersonation claims mismatch: %+v", impClaims)
	}

	users, err := store.ListUsers(ctx)
	if err != nil {
		t.Fatalf("failed to list users: %v", err)
	}
	if len(users) != 2 {
		t.Fatalf("expected 2 users, got %d", len(users))
	}
}

func TestInvalidTokens(t *testing.T) {
	pool := testutil.Open(t)
	store := auth.NewStore(pool, "test-secret")

	_, err := store.ParseToken("not.a.valid.jwt")
	if err == nil {
		t.Fatalf("expected error parsing invalid token")
	}

	tampered := "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1aWQiOiIxMjM0In0.invalidsig"
	_, err = store.ParseToken(tampered)
	if err == nil {
		t.Fatalf("expected error parsing tampered token")
	}

	_, _, err = store.Impersonate(context.Background(), uuid.New(), uuid.New())
	if err == nil {
		t.Fatalf("expected error when impersonator does not exist")
	}
}
