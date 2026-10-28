package event_test

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestRecordAckAutoAttemptCap(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "cap-test",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	ev, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"n":1}`),
		ContentType: "application/json",
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}

	first, err := events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		Error:          "connection refused",
		DurationMs:     10,
	})
	if err != nil {
		t.Fatalf("first ack: %v", err)
	}
	if first.ForwardingStatus != event.StatusRetryScheduled {
		t.Fatalf("after 1st failure want RETRY_SCHEDULED, got %s", first.ForwardingStatus)
	}
	if first.AttemptCount != 1 {
		t.Fatalf("after 1st failure want attempt_count=1, got %d", first.AttemptCount)
	}

	second, err := events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		Error:          "connection refused",
		DurationMs:     12,
	})
	if err != nil {
		t.Fatalf("second ack: %v", err)
	}
	if second.ForwardingStatus != event.StatusDeadLettered {
		t.Fatalf("after 2nd failure want DEAD_LETTERED, got %s", second.ForwardingStatus)
	}
	if second.AttemptCount != 2 {
		t.Fatalf("after 2nd failure want attempt_count=2, got %d", second.AttemptCount)
	}

	pending, err := events.ListPendingForEndpoint(ctx, ep.ID, 50)
	if err != nil {
		t.Fatalf("list pending: %v", err)
	}
	for _, p := range pending {
		if p.ID == ev.ID {
			t.Fatal("terminal DEAD_LETTERED event must not appear in pending list")
		}
	}

	replay, err := events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     200,
		Headers:        map[string]string{"content-type": "application/json"},
		Body:           `{"ok":true}`,
		DurationMs:     5,
	})
	if err != nil {
		t.Fatalf("manual replay ack: %v", err)
	}
	if replay.ForwardingStatus != event.StatusForwarded {
		t.Fatalf("replay success want FORWARDED, got %s", replay.ForwardingStatus)
	}
	if replay.AttemptCount != 3 {
		t.Fatalf("replay success want attempt_count=3, got %d", replay.AttemptCount)
	}
	timeline, err := events.ListTimeline(ctx, ev.ID)
	if err != nil {
		t.Fatalf("list timeline: %v", err)
	}
	var response event.TimelineEntry
	for _, entry := range timeline {
		if entry.Type == "response" {
			response = entry
		}
	}
	var metadata map[string]any
	if err := json.Unmarshal(response.Metadata, &metadata); err != nil {
		t.Fatalf("decode response metadata: %v", err)
	}
	if metadata["status_code"] != float64(200) || metadata["duration_ms"] != float64(5) {
		t.Fatalf("response trace metadata = %v", metadata)
	}
}
