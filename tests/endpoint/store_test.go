package endpoint_test

import (
	"context"
	"encoding/base64"
	"regexp"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/auth"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestEndpointStoreLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := endpoint.NewStore(pool)

	ep, err := store.Create(ctx, endpoint.CreateInput{
		Name:      "alpha",
		Slug:      "alpha-slug",
		ForwardTo: "http://localhost:8000/hook",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if !strings.HasPrefix(ep.SecretKey, "ws_sec_") {
		t.Fatalf("unexpected secret prefix: %s", ep.SecretKey)
	}
	if ep.Visibility != endpoint.VisibilityPublic {
		t.Fatalf("expected default public visibility, got %s", ep.Visibility)
	}

	listed, err := store.List(ctx)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(listed) != 1 {
		t.Fatalf("want 1 endpoint, got %d", len(listed))
	}

	bySlug, err := store.GetActiveBySlug(ctx, "alpha-slug")
	if err != nil {
		t.Fatalf("active by slug: %v", err)
	}
	if bySlug.ID != ep.ID {
		t.Fatalf("id mismatch")
	}

	name := "beta"
	fwd := "http://localhost:8001/hook"
	active := false
	vis := endpoint.VisibilityPrivate
	code := 200
	customBody := `{"ok":true}`
	updated, err := store.Update(ctx, ep.ID, endpoint.UpdateInput{
		Name:               &name,
		ForwardTo:          &fwd,
		IsActive:           &active,
		Visibility:         &vis,
		CustomResponseCode: &code,
		CustomResponseBody: &customBody,
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Name != "beta" || updated.ForwardTo != fwd || updated.IsActive || updated.Visibility != endpoint.VisibilityPrivate || updated.CustomResponseCode != 200 {
		t.Fatalf("unexpected update: %+v", updated)
	}

	if _, err := store.GetActiveBySlug(ctx, "alpha-slug"); err != endpoint.ErrNotFound {
		t.Fatalf("inactive should not resolve as active, err=%v", err)
	}

	if err := store.Delete(ctx, ep.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := store.GetByID(ctx, ep.ID); err != endpoint.ErrNotFound {
		t.Fatalf("want not found after delete, err=%v", err)
	}
}

func TestEndpointCreateGeneratesSlug(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	store := endpoint.NewStore(pool)
	ep, err := store.Create(context.Background(), endpoint.CreateInput{Name: "anon"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if !strings.HasPrefix(ep.Slug, "e_") || len(ep.Slug) != 45 {
		t.Fatalf("expected slug with e_ prefix and length 45, got %s", ep.Slug)
	}
}

func TestSecureSlugProperties(t *testing.T) {
	urlSafeRegex := regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
	seen := make(map[string]struct{}, 1000)

	expectedRawLen := base64.RawURLEncoding.EncodedLen(32)
	if expectedRawLen != 43 {
		t.Fatalf("expected 43 characters for 32 unpadded base64url bytes, got %d", expectedRawLen)
	}

	for i := 0; i < 1000; i++ {
		slug, err := endpoint.GenerateSlug()
		if err != nil {
			t.Fatalf("GenerateSlug failed: %v", err)
		}

		if !strings.HasPrefix(slug, endpoint.SlugPrefix) {
			t.Fatalf("slug missing prefix %q: %s", endpoint.SlugPrefix, slug)
		}

		raw := slug[len(endpoint.SlugPrefix):]

		if len(raw) != expectedRawLen {
			t.Fatalf("expected raw slug length %d, got %d for slug %s", expectedRawLen, len(raw), slug)
		}
		if len(slug) != len(endpoint.SlugPrefix)+expectedRawLen {
			t.Fatalf("expected total slug length %d, got %d", len(endpoint.SlugPrefix)+expectedRawLen, len(slug))
		}

		if !urlSafeRegex.MatchString(slug) {
			t.Fatalf("slug %q contains non-URL-safe characters", slug)
		}

		if strings.ContainsAny(slug, "+/=") {
			t.Fatalf("slug %q contains forbidden characters (+, /, or =)", slug)
		}

		if _, exists := seen[slug]; exists {
			t.Fatalf("collision detected on iteration %d: slug %s generated twice", i, slug)
		}
		seen[slug] = struct{}{}
	}
}

func TestPostgresSlugUniqueConstraint(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := endpoint.NewStore(pool)

	fixedSlug := "e_fixed_unique_test_slug_12345"

	_, err := store.Create(ctx, endpoint.CreateInput{
		Name: "First",
		Slug: fixedSlug,
	})
	if err != nil {
		t.Fatalf("failed to insert initial endpoint: %v", err)
	}

	_, err = store.Create(ctx, endpoint.CreateInput{
		Name: "Second",
		Slug: fixedSlug,
	})
	if err == nil {
		t.Fatalf("expected unique constraint violation error on duplicate slug, got nil")
	}
	if !strings.Contains(err.Error(), "duplicate key") && !strings.Contains(err.Error(), "23505") && !strings.Contains(err.Error(), "unique") {
		t.Fatalf("expected unique violation error, got %v", err)
	}
}

func TestSlugCollisionAutoRegeneration(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := endpoint.NewStore(pool)

	ep1, err := store.Create(ctx, endpoint.CreateInput{Name: "Webhook 1"})
	if err != nil {
		t.Fatalf("failed to create first webhook: %v", err)
	}

	ep2, err := store.Create(ctx, endpoint.CreateInput{Name: "Webhook 2"})
	if err != nil {
		t.Fatalf("failed to create second webhook: %v", err)
	}

	if ep1.Slug == ep2.Slug {
		t.Fatalf("expected distinct slugs for consecutive webhooks, both got %s", ep1.Slug)
	}
}

func TestEndpointScopingAndClaiming(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := endpoint.NewStore(pool)
	authStore := auth.NewStore(pool, "test-secret")

	user, err := authStore.CreateUser(ctx, "alice@wireshed.dev", "password123", auth.RoleUser)
	if err != nil {
		t.Fatalf("failed to create user: %v", err)
	}

	deviceID := "dev_test_device_123"

	anonEp, err := store.Create(ctx, endpoint.CreateInput{
		Name:       "Anon Hook",
		DeviceID:   deviceID,
		Visibility: endpoint.VisibilityPublic,
	})
	if err != nil {
		t.Fatalf("failed to create anon endpoint: %v", err)
	}
	if anonEp.DeviceID != deviceID || anonEp.UserID != nil {
		t.Fatalf("expected anon endpoint to have deviceID and no userID")
	}

	userEp, err := store.Create(ctx, endpoint.CreateInput{
		Name:       "Private User Hook",
		UserID:     &user.ID,
		Visibility: endpoint.VisibilityPrivate,
	})
	if err != nil {
		t.Fatalf("failed to create user endpoint: %v", err)
	}
	if userEp.UserID == nil || *userEp.UserID != user.ID {
		t.Fatalf("expected user endpoint to have userID")
	}

	byDevice, err := store.ListByDevice(ctx, deviceID)
	if err != nil {
		t.Fatalf("failed to list by device: %v", err)
	}
	if len(byDevice) != 1 || byDevice[0].ID != anonEp.ID {
		t.Fatalf("expected 1 anon endpoint by device, got %d", len(byDevice))
	}

	byUser, err := store.ListByUser(ctx, user.ID)
	if err != nil {
		t.Fatalf("failed to list by user: %v", err)
	}
	if len(byUser) != 1 || byUser[0].ID != userEp.ID {
		t.Fatalf("expected 1 user endpoint, got %d", len(byUser))
	}

	byUserAndDevice, err := store.ListByUserAndDevice(ctx, user.ID, deviceID)
	if err != nil {
		t.Fatalf("failed to list by user and device: %v", err)
	}
	if len(byUserAndDevice) != 2 {
		t.Fatalf("expected 2 endpoints for user and device, got %d", len(byUserAndDevice))
	}

	claimed, err := store.ClaimDeviceEndpoints(ctx, deviceID, user.ID, nil)
	if err != nil {
		t.Fatalf("failed to claim endpoints: %v", err)
	}
	if claimed != 1 {
		t.Fatalf("expected 1 endpoint claimed, got %d", claimed)
	}

	byUserAfterClaim, err := store.ListByUser(ctx, user.ID)
	if err != nil {
		t.Fatalf("failed to list after claim: %v", err)
	}
	if len(byUserAfterClaim) != 2 {
		t.Fatalf("expected 2 endpoints under user after claim, got %d", len(byUserAfterClaim))
	}

	byDeviceAfterClaim, err := store.ListByDevice(ctx, deviceID)
	if err != nil {
		t.Fatalf("failed to list by device after claim: %v", err)
	}
	if len(byDeviceAfterClaim) != 0 {
		t.Fatalf("expected 0 unclaimed endpoints for device, got %d", len(byDeviceAfterClaim))
	}
}
