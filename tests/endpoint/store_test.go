package endpoint_test

import (
	"context"
	"strings"
	"testing"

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
	updated, err := store.Update(ctx, ep.ID, endpoint.UpdateInput{
		Name:      &name,
		ForwardTo: &fwd,
		IsActive:  &active,
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Name != "beta" || updated.ForwardTo != fwd || updated.IsActive {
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
	if ep.Slug == "" {
		t.Fatal("expected generated slug")
	}
}
