package event_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestCreateReceivedStoreFirst(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "store-first"})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	raw := []byte(`{"hello":"world"}`)
	ev, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{"x-test": "1"},
		QueryParams: map[string]string{"a": "b"},
		RawBody:     raw,
		ContentType: "application/json",
		IPAddress:   "127.0.0.1",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if ev.ForwardingStatus != event.StatusReceived {
		t.Fatalf("want RECEIVED, got %s", ev.ForwardingStatus)
	}
	if ev.RawBody != string(raw) {
		t.Fatalf("raw body mutated: %q", ev.RawBody)
	}
	if ev.AttemptCount != 0 {
		t.Fatalf("want attempt_count=0, got %d", ev.AttemptCount)
	}
}
