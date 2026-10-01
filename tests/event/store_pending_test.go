package event_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestListPendingExcludesHighAttemptCount(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "pending-test",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	queued, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"q":1}`),
	})
	if err != nil {
		t.Fatalf("create queued event: %v", err)
	}
	if err := events.MarkQueued(ctx, queued.ID, "no bridge clients connected"); err != nil {
		t.Fatalf("mark queued: %v", err)
	}

	exhausted, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"e":1}`),
	})
	if err != nil {
		t.Fatalf("create exhausted event: %v", err)
	}
	_, err = pool.Exec(ctx, `
		UPDATE webhook_events
		SET forwarding_status = $2, attempt_count = $3, last_error = $4
		WHERE id = $1
	`, exhausted.ID, event.StatusFailed, event.MaxAutoForwardAttempts, "connection refused")
	if err != nil {
		t.Fatalf("force exhausted: %v", err)
	}

	pending, err := events.ListPendingForEndpoint(ctx, ep.ID, 50)
	if err != nil {
		t.Fatalf("list pending: %v", err)
	}
	if len(pending) != 1 {
		t.Fatalf("want 1 pending event, got %d", len(pending))
	}
	if pending[0].ID != queued.ID {
		t.Fatalf("want queued event in pending, got %s", pending[0].ID)
	}
}
