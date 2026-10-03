package event_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestGetEndpointStats_EmptyAndAggregations(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()

	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	// 1. Empty DB check
	stats, err := events.GetEndpointStats(ctx)
	if err != nil {
		t.Fatalf("expected no error on empty store, got %v", err)
	}
	if len(stats) != 0 {
		t.Fatalf("expected empty stats map, got %d entries", len(stats))
	}

	// 2. Create endpoints
	ep1, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "test-endpoint-1",
		ForwardTo: "http://localhost:8081/webhook",
	})
	if err != nil {
		t.Fatalf("failed to create ep1: %v", err)
	}

	ep2, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "test-endpoint-2",
		ForwardTo: "http://localhost:8082/webhook",
	})
	if err != nil {
		t.Fatalf("failed to create ep2: %v", err)
	}

	// 3. Populate ep1 events and attempts:
	// Event 1: single successful delivery (attempt 1 -> FORWARDED)
	ev1, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep1.ID,
		Method:      "POST",
		Path:        "/h/" + ep1.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"msg":"first"}`),
	})
	if err != nil {
		t.Fatalf("failed to create ev1: %v", err)
	}
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:        ev1.ID,
		EndpointTarget: ep1.ForwardTo,
		StatusCode:     200,
		DurationMs:     15,
	})
	if err != nil {
		t.Fatalf("failed to ack ev1: %v", err)
	}

	// Event 2: first attempt fails (500), second attempt succeeds (retrigger / retry -> 200 FORWARDED)
	ev2, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep1.ID,
		Method:      "POST",
		Path:        "/h/" + ep1.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"msg":"second"}`),
	})
	if err != nil {
		t.Fatalf("failed to create ev2: %v", err)
	}
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:        ev2.ID,
		EndpointTarget: ep1.ForwardTo,
		StatusCode:     500,
		Error:          "upstream 500 error",
		DurationMs:     20,
	})
	if err != nil {
		t.Fatalf("failed to ack ev2 attempt 1: %v", err)
	}
	// Re-attempt ev2
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:        ev2.ID,
		EndpointTarget: ep1.ForwardTo,
		StatusCode:     200,
		DurationMs:     18,
	})
	if err != nil {
		t.Fatalf("failed to ack ev2 attempt 2: %v", err)
	}

	// Event 3: two consecutive failures -> DEAD_LETTERED
	ev3, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep1.ID,
		Method:      "POST",
		Path:        "/h/" + ep1.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"msg":"third"}`),
	})
	if err != nil {
		t.Fatalf("failed to create ev3: %v", err)
	}
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:          ev3.ID,
		EndpointTarget:   ep1.ForwardTo,
		Error:            "connection refused",
		DurationMs:       10,
		RetryMaxAttempts: 2,
	})
	if err != nil {
		t.Fatalf("failed to ack ev3 attempt 1: %v", err)
	}
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:          ev3.ID,
		EndpointTarget:   ep1.ForwardTo,
		Error:            "connection refused again",
		DurationMs:       12,
		RetryMaxAttempts: 2,
	})
	if err != nil {
		t.Fatalf("failed to ack ev3 attempt 2: %v", err)
	}

	// 4. Query stats for all endpoints
	allStats, err := events.GetEndpointStats(ctx)
	if err != nil {
		t.Fatalf("failed to get endpoint stats: %v", err)
	}

	st1, ok := allStats[ep1.ID]
	if !ok {
		t.Fatalf("expected stats for ep1, but none returned")
	}

	// Total events on ep1: 3
	if st1.TotalEvents != 3 {
		t.Errorf("expected 3 total events, got %d", st1.TotalEvents)
	}
	// Total attempts on ep1: ev1(1) + ev2(2) + ev3(2) = 5
	if st1.TotalAttempts != 5 {
		t.Errorf("expected 5 total attempts, got %d", st1.TotalAttempts)
	}
	// Forwarded: ev1 (forwarded), ev2 (forwarded) = 2
	if st1.Forwarded != 2 {
		t.Errorf("expected 2 forwarded events, got %d", st1.Forwarded)
	}
	// Failed / Dead-lettered: ev3 (dead lettered) = 1
	if st1.Failed != 1 {
		t.Errorf("expected 1 failed event, got %d", st1.Failed)
	}
	// Retriggered: total attempts (5) - distinct attempted events (3) = 2
	if st1.Retriggered != 2 {
		t.Errorf("expected 2 retriggered dispatches, got %d", st1.Retriggered)
	}
	// Success rate: 2 forwarded / (2 forwarded + 1 failed) = 66.7%
	if st1.SuccessRate != 66.7 {
		t.Errorf("expected success rate 66.7%%, got %.1f%%", st1.SuccessRate)
	}

	// 5. Test filtered query by specific endpoint ID
	filteredStats, err := events.GetEndpointStats(ctx, ep1.ID)
	if err != nil {
		t.Fatalf("failed to get filtered endpoint stats: %v", err)
	}
	if len(filteredStats) != 1 {
		t.Errorf("expected 1 entry in filtered stats, got %d", len(filteredStats))
	}
	if filteredStats[ep1.ID].TotalEvents != 3 {
		t.Errorf("expected 3 events for ep1 in filtered query, got %d", filteredStats[ep1.ID].TotalEvents)
	}

	// ep2 has no events -> should not be in map
	if _, ok := allStats[ep2.ID]; ok {
		t.Errorf("expected ep2 without events not to be in stats map")
	}
}
