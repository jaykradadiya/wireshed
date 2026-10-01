package event_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestDeleteOlderThanRetention(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name: "retention-test",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	oldID := uuid.New()
	freshID := uuid.New()
	_, err = events.CreateReceived(ctx, event.CreateInput{
		ID:          oldID,
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"old":1}`),
	})
	if err != nil {
		t.Fatalf("create old event: %v", err)
	}
	_, err = events.CreateReceived(ctx, event.CreateInput{
		ID:          freshID,
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"fresh":1}`),
	})
	if err != nil {
		t.Fatalf("create fresh event: %v", err)
	}

	_, err = pool.Exec(ctx, `
		UPDATE webhook_events SET received_at = NOW() - INTERVAL '80 hours' WHERE id = $1
	`, oldID)
	if err != nil {
		t.Fatalf("backdate old event: %v", err)
	}

	deleted, err := events.DeleteOlderThan(ctx, 72*time.Hour)
	if err != nil {
		t.Fatalf("prune: %v", err)
	}
	if deleted != 1 {
		t.Fatalf("want 1 deleted, got %d", deleted)
	}

	if _, err := events.GetByID(ctx, oldID); err != event.ErrNotFound {
		t.Fatalf("old event should be gone, err=%v", err)
	}
	if _, err := events.GetByID(ctx, freshID); err != nil {
		t.Fatalf("fresh event should remain: %v", err)
	}
}
