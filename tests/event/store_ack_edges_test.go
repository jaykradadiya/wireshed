package event_test

import (
	"context"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestRecordAckSuccessAndHTTPFailure(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "ack-edges",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	okEv, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"ok":1}`),
	})
	if err != nil {
		t.Fatalf("create ok event: %v", err)
	}
	forwarded, err := events.RecordAck(ctx, event.AckInput{
		EventID:        okEv.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     201,
		Headers:        map[string]string{"x": "y"},
		Body:           `{"saved":true}`,
		DurationMs:     3,
	})
	if err != nil {
		t.Fatalf("success ack: %v", err)
	}
	if forwarded.ForwardingStatus != event.StatusForwarded {
		t.Fatalf("want FORWARDED, got %s", forwarded.ForwardingStatus)
	}
	attempts, err := events.ListAttempts(ctx, okEv.ID)
	if err != nil {
		t.Fatalf("list attempts: %v", err)
	}
	if len(attempts) != 1 || attempts[0].ResponseStatus == nil || *attempts[0].ResponseStatus != 201 {
		t.Fatalf("unexpected attempts: %+v", attempts)
	}

	failEv, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"fail":1}`),
	})
	if err != nil {
		t.Fatalf("create fail event: %v", err)
	}
	failed, err := events.RecordAck(ctx, event.AckInput{
		EventID:        failEv.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     500,
		DurationMs:     4,
	})
	if err != nil {
		t.Fatalf("http fail ack: %v", err)
	}
	if failed.ForwardingStatus != event.StatusRetryScheduled {
		t.Fatalf("HTTP 500 want RETRY_SCHEDULED (retryable, under attempt cap), got %s", failed.ForwardingStatus)
	}
}

func TestRecordAckTerminalSkipErrors(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "skip", ForwardTo: "http://localhost:1"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	ev, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/x",
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{}`),
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}

	disabled, err := events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		Error:          "local forwarding disabled",
		DurationMs:     0,
	})
	if err != nil {
		t.Fatalf("skip ack: %v", err)
	}
	if disabled.ForwardingStatus != event.StatusFailed {
		t.Fatalf("terminal skip want FAILED, got %s", disabled.ForwardingStatus)
	}
}

func TestRecordAckTruncatesResponseBody(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "trunc", ForwardTo: "http://localhost:1"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	ev, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/x",
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{}`),
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}
	big := strings.Repeat("a", event.MaxResponseBodyStore+100)
	_, err = events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     200,
		Body:           big,
		DurationMs:     1,
	})
	if err != nil {
		t.Fatalf("ack: %v", err)
	}
	attempts, err := events.ListAttempts(ctx, ev.ID)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(attempts) != 1 || attempts[0].ResponseBody == nil {
		t.Fatalf("want stored body: %+v", attempts)
	}
	if len(*attempts[0].ResponseBody) != event.MaxResponseBodyStore {
		t.Fatalf("want truncated len %d, got %d", event.MaxResponseBodyStore, len(*attempts[0].ResponseBody))
	}
}

func TestMarkInspectOnlyAndDelete(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)

	ep, err := endpoints.Create(ctx, endpoint.CreateInput{Name: "del"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	ev, err := events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/x",
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{}`),
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}
	if err := events.MarkInspectOnly(ctx, ev.ID, "forward_to not set"); err != nil {
		t.Fatalf("mark inspect: %v", err)
	}
	got, err := events.GetByID(ctx, ev.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if got.ForwardingStatus != event.StatusReceived {
		t.Fatalf("want RECEIVED, got %s", got.ForwardingStatus)
	}
	if err := events.Delete(ctx, ev.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := events.GetByID(ctx, ev.ID); err != event.ErrNotFound {
		t.Fatalf("want not found, got %v", err)
	}
}
