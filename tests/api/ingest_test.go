package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/google/uuid"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/internal/system"
)

func ingest(t *testing.T, env *testEnv, slug string, body []byte) uuid.UUID {
	t.Helper()
	res := env.publicReq(t, http.MethodPost, "/h/"+slug, bytes.NewReader(body), map[string]string{"Content-Type": "application/json"})
	defer res.Body.Close()
	if res.StatusCode != http.StatusAccepted {
		msg, _ := io.ReadAll(res.Body)
		t.Fatalf("ingest want 202, got %d body=%s", res.StatusCode, msg)
	}
	var accepted struct {
		EventID uuid.UUID `json:"event_id"`
	}
	if err := json.NewDecoder(res.Body).Decode(&accepted); err != nil {
		t.Fatalf("decode ingest: %v", err)
	}
	return accepted.EventID
}

// Every body must come back exactly as it was sent, through storage, the API
// and the frame sent to the browser.
func TestIngestKeepsExactBytes(t *testing.T) {
	env := newTestEnv(t)
	ep, err := env.endpoints.Create(context.Background(), endpoint.CreateInput{Name: "bytes", ForwardTo: "http://localhost:3000"})
	if err != nil {
		t.Fatal(err)
	}
	allBytes := make([]byte, 256)
	for i := range allBytes {
		allBytes[i] = byte(i)
	}
	cases := map[string]struct {
		body   []byte
		binary bool
	}{
		"empty":                   {nil, false},
		"json with odd spacing":   {[]byte("{ \"b\":1,\r\n\t\"a\" : 1.0 }"), false},
		"unicode text":            {[]byte("નમસ્તે \ufffd ok"), false},
		"json with escaped NUL":   {[]byte(`{"a":"\u0000"}`), false},
		"json with latin-1 bytes": {[]byte("{\"name\":\"Jos\xe9\"}"), true},
		"raw NUL bytes":           {[]byte("a\x00b"), true},
		"every byte value":        {allBytes, true},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			id := ingest(t, env, ep.Slug, tc.body)
			exact := func(where, text string, raw []byte) {
				t.Helper()
				if (raw != nil) != tc.binary {
					t.Fatalf("%s: raw bytes present=%v, want %v", where, raw != nil, tc.binary)
				}
				got := []byte(text)
				if raw != nil {
					got = raw
				}
				if !bytes.Equal(got, tc.body) {
					t.Fatalf("%s: body changed: got %q want %q", where, got, tc.body)
				}
			}
			stored, err := env.events.GetByID(context.Background(), id)
			if err != nil {
				t.Fatal(err)
			}
			exact("store", stored.RawBody, stored.RawBytes)

			disp, ok := env.hub.lastDispatch()
			if !ok || disp.EventID != id {
				t.Fatal("event was not dispatched")
			}
			frame, _ := json.Marshal(disp)
			var decoded struct {
				RawBody  string `json:"raw_body"`
				RawBytes []byte `json:"raw_body_base64"`
			}
			if err := json.Unmarshal(frame, &decoded); err != nil {
				t.Fatal(err)
			}
			exact("frame", decoded.RawBody, decoded.RawBytes)
		})
	}
}

// Guards the ingest path against new per-webhook queries creeping in.
func TestIngestQueryBudget(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	limit := 1000
	inspect, err := env.endpoints.Create(ctx, endpoint.CreateInput{Name: "inspect"})
	if err != nil {
		t.Fatal(err)
	}
	limited, err := env.endpoints.Create(ctx, endpoint.CreateInput{Name: "limited"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.endpoints.Update(ctx, limited.ID, endpoint.UpdateInput{RateLimitPerMinute: &limit}); err != nil {
		t.Fatal(err)
	}
	forward, err := env.endpoints.Create(ctx, endpoint.CreateInput{Name: "forward", ForwardTo: "http://localhost:3000"})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, slug string
		clients    bool
		want       int64
	}{
		{"stored for inspection", inspect.Slug, false, 2},
		{"with a rate limit", limited.Slug, false, 3},
		{"forwarded to a browser", forward.Slug, true, 3},
		{"no browser connected", forward.Slug, false, 4},
	} {
		t.Run(tc.name, func(t *testing.T) {
			env.hub.hasClients = tc.clients
			before := env.queries.Load()
			ingest(t, env, tc.slug, []byte(`{"a":1}`))
			if got := env.queries.Load() - before; got != tc.want {
				t.Fatalf("used %d queries, want %d", got, tc.want)
			}
		})
	}
}

func TestIngestInspectOnlyHistory(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{Name: "history"})
	if err != nil {
		t.Fatal(err)
	}
	id := ingest(t, env, ep.Slug, []byte(`{}`))
	ev, err := env.events.GetByID(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if ev.ForwardingStatus != event.StatusReceived || ev.LastError == nil || ev.NextAttemptAt != nil {
		t.Fatalf("unexpected inspect-only event: %+v", ev)
	}
	timeline, err := env.events.ListTimeline(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if len(timeline) != 2 || timeline[0].Type != "received" || timeline[1].Type != "inspect_only" {
		t.Fatalf("unexpected timeline: %+v", timeline)
	}
	if len(env.hub.updated) != 1 || env.hub.updated[0].EventID != id {
		t.Fatalf("browser was not told about the event: %+v", env.hub.updated)
	}
}

func TestIngestAppliesPauseImmediately(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	if err := env.system.Set(ctx, system.ConfigMaxEvents, 500); err != nil {
		t.Fatal(err)
	}
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{Name: "pause"})
	if err != nil {
		t.Fatal(err)
	}
	ingest(t, env, ep.Slug, []byte(`{}`))
	target, err := env.endpoints.GetForIngest(ctx, ep.Slug, system.ConfigMaxEvents)
	if err != nil {
		t.Fatal(err)
	}
	if got := system.ParseInt(target.DefaultMaxEvents, 100); got != 500 {
		t.Fatalf("default event limit = %d, want 500", got)
	}
	paused := true
	if _, err := env.endpoints.Update(ctx, ep.ID, endpoint.UpdateInput{IsPaused: &paused}); err != nil {
		t.Fatal(err)
	}
	res := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, bytes.NewReader([]byte(`{}`)), nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("paused endpoint returned %d, want 503", res.StatusCode)
	}
}
