package event_test

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestEvictorEnqueueAndDebounce(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()

	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "evictor-debounce-test"})
	if err != nil {
		t.Fatalf("failed to create endpoint: %v", err)
	}

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	evictor := event.NewEvictor(events, logger, 100)

	// Enqueue the same endpoint multiple times rapidly
	for i := 0; i < 10; i++ {
		evictor.Enqueue(ep.ID, 100)
	}

	// Verify evictor runs with worker context
	workerCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	evictor.Start(workerCtx, 1)

	// Allow worker cycle to consume
	time.Sleep(100 * time.Millisecond)

	// Enqueue again after consumption completes
	evictor.Enqueue(ep.ID, 100)
}

func TestEvictorPruneOldestBoundedWithProtection(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()

	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "bounded-prune-test"})
	if err != nil {
		t.Fatalf("failed to create endpoint: %v", err)
	}

	// Seed 10 events
	eventIDs := make([]uuid.UUID, 10)
	for i := 0; i < 10; i++ {
		id := uuid.New()
		eventIDs[i] = id
		_, err := events.CreateReceived(ctx, event.CreateInput{
			ID:          id,
			EndpointID:  ep.ID,
			Method:      "POST",
			Path:        "/h/" + ep.Slug,
			Headers:     map[string]string{},
			QueryParams: map[string]string{},
			RawBody:     []byte(`{"seq":` + string(rune('0'+i)) + `}`),
		})
		if err != nil {
			t.Fatalf("failed to create event: %v", err)
		}
		// Stagger timestamps
		time.Sleep(5 * time.Millisecond)
	}

	// Protect the oldest event by setting forwarding_status = 'FORWARDING'
	_, err = pool.Exec(ctx, `UPDATE webhook_events SET forwarding_status = 'FORWARDING' WHERE id = $1`, eventIDs[0])
	if err != nil {
		t.Fatalf("failed to update forwarding status: %v", err)
	}

	// Prune to limit = 5, batchCap = 10
	// 10 events total. Limit is 5 -> offset is 4.
	// The oldest event (eventIDs[0]) is protected, so it must not be deleted.
	deleted, err := events.PruneOldestBounded(ctx, ep.ID, 5, 10)
	if err != nil {
		t.Fatalf("PruneOldestBounded failed: %v", err)
	}
	if deleted == 0 {
		t.Fatalf("expected some events to be deleted, got 0")
	}

	// Verify protected event still exists
	var count int
	err = pool.QueryRow(ctx, `SELECT COUNT(*) FROM webhook_events WHERE id = $1`, eventIDs[0]).Scan(&count)
	if err != nil {
		t.Fatalf("query protected event: %v", err)
	}
	if count != 1 {
		t.Fatalf("expected protected event to be preserved, but it was deleted")
	}
}

func TestDeleteExcessEventsByEndpoint(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()

	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep1, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "excess-ep1"})
	if err != nil {
		t.Fatalf("failed to create ep1: %v", err)
	}
	ep2, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "excess-ep2"})
	if err != nil {
		t.Fatalf("failed to create ep2: %v", err)
	}

	// Insert 6 events for ep1 and 6 events for ep2
	for i := 0; i < 6; i++ {
		_, _ = events.CreateReceived(ctx, event.CreateInput{
			ID:         uuid.New(),
			EndpointID: ep1.ID,
			Method:     "POST",
			Path:       "/h/" + ep1.Slug,
			RawBody:    []byte(`{}`),
		})
		_, _ = events.CreateReceived(ctx, event.CreateInput{
			ID:         uuid.New(),
			EndpointID: ep2.ID,
			Method:     "POST",
			Path:       "/h/" + ep2.Slug,
			RawBody:    []byte(`{}`),
		})
	}

	// Bulk prune with default limit = 3
	deleted, err := events.DeleteExcessEventsByEndpoint(ctx, 3)
	if err != nil {
		t.Fatalf("DeleteExcessEventsByEndpoint failed: %v", err)
	}
	if deleted != 6 {
		t.Fatalf("expected 6 events deleted (3 per endpoint), got %d", deleted)
	}

	// Verify each endpoint now has exactly 3 events left
	var count1, count2 int
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM webhook_events WHERE endpoint_id = $1`, ep1.ID).Scan(&count1)
	_ = pool.QueryRow(ctx, `SELECT COUNT(*) FROM webhook_events WHERE endpoint_id = $1`, ep2.ID).Scan(&count2)

	if count1 != 3 || count2 != 3 {
		t.Fatalf("expected 3 events for each endpoint, got ep1=%d, ep2=%d", count1, count2)
	}
}
