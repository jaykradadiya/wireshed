package api_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/wireshed/wireshed/internal/bridge"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
)

func TestHealthz(t *testing.T) {
	env := newTestEnv(t)
	res := env.publicReq(t, http.MethodGet, "/healthz", nil, nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("want 200, got %d", res.StatusCode)
	}
	body, _ := io.ReadAll(res.Body)
	if string(body) != "ok" {
		t.Fatalf("want ok, got %q", body)
	}
}

func TestAdminAuthRequired(t *testing.T) {
	env := newTestEnv(t)
	req := httptest.NewRequest(http.MethodGet, "/v1/endpoints", nil)
	rec := httptest.NewRecorder()
	env.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("want 401, got %d", rec.Code)
	}
}

func TestEndpointCRUDAndIngestFlows(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()

	createBody := `{"name":"demo","slug":"demo-flow","forward_to":"http://localhost:9999/hook"}`
	res := env.adminReq(t, http.MethodPost, "/v1/endpoints", strings.NewReader(createBody))
	defer res.Body.Close()
	if res.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(res.Body)
		t.Fatalf("create endpoint status=%d body=%s", res.StatusCode, body)
	}
	var created struct {
		Endpoint endpoint.Endpoint `json:"endpoint"`
	}
	if err := json.NewDecoder(res.Body).Decode(&created); err != nil {
		t.Fatalf("decode create: %v", err)
	}
	if created.Endpoint.Slug != "demo-flow" {
		t.Fatalf("want slug demo-flow, got %s", created.Endpoint.Slug)
	}
	if created.Endpoint.SecretKey == "" {
		t.Fatal("expected secret_key on create")
	}

	listRes := env.adminReq(t, http.MethodGet, "/v1/endpoints", nil)
	defer listRes.Body.Close()
	if listRes.StatusCode != http.StatusOK {
		t.Fatalf("list endpoints: %d", listRes.StatusCode)
	}

	env.hub.hasClients = false
	raw := `{"hello":"world"}`
	ingest := env.publicReq(t, http.MethodPost, "/h/demo-flow", strings.NewReader(raw), map[string]string{
		"Content-Type": "application/json",
		"X-Test":       "1",
	})
	defer ingest.Body.Close()
	if ingest.StatusCode != http.StatusAccepted {
		body, _ := io.ReadAll(ingest.Body)
		t.Fatalf("ingest want 202, got %d body=%s", ingest.StatusCode, body)
	}
	var accepted struct {
		EventID string `json:"event_id"`
		Status  string `json:"status"`
	}
	if err := json.NewDecoder(ingest.Body).Decode(&accepted); err != nil {
		t.Fatalf("decode ingest: %v", err)
	}
	if accepted.Status != "accepted" || accepted.EventID == "" {
		t.Fatalf("unexpected ingest body: %+v", accepted)
	}

	eventID, err := uuid.Parse(accepted.EventID)
	if err != nil {
		t.Fatalf("parse event id: %v", err)
	}
	stored, err := env.events.GetByID(ctx, eventID)
	if err != nil {
		t.Fatalf("get event: %v", err)
	}
	if stored.RawBody != raw {
		t.Fatalf("raw body mutated: %q", stored.RawBody)
	}
	if stored.ForwardingStatus != event.StatusQueued {
		t.Fatalf("no clients want QUEUED, got %s", stored.ForwardingStatus)
	}
	if stored.LastError == nil || !strings.Contains(*stored.LastError, "no bridge clients") {
		t.Fatalf("want no-clients last_error, got %v", stored.LastError)
	}

	disp, ok := env.hub.lastDispatch()
	if !ok {
		t.Fatal("expected dispatch attempt")
	}
	if disp.RawBody != raw {
		t.Fatalf("dispatch raw_body mutated: %q", disp.RawBody)
	}

	env.hub.hasClients = true
	env.hub.onAck(bridge.AckFrame{
		EventID:    eventID,
		StatusCode: 200,
		Headers:    map[string]string{"content-type": "application/json"},
		Body:       `{"ok":true}`,
		DurationMs: 11,
	}, "http://localhost:9999/hook")

	afterAck, err := env.events.GetByID(ctx, eventID)
	if err != nil {
		t.Fatalf("get after ack: %v", err)
	}
	if afterAck.ForwardingStatus != event.StatusForwarded {
		t.Fatalf("want FORWARDED after ack, got %s", afterAck.ForwardingStatus)
	}

	detailRes := env.adminReq(t, http.MethodGet, "/v1/events/"+eventID.String(), nil)
	defer detailRes.Body.Close()
	if detailRes.StatusCode != http.StatusOK {
		t.Fatalf("get event detail: %d", detailRes.StatusCode)
	}
	var detail struct {
		Event    event.Event     `json:"event"`
		Attempts []event.Attempt `json:"attempts"`
	}
	if err := json.NewDecoder(detailRes.Body).Decode(&detail); err != nil {
		t.Fatalf("decode detail: %v", err)
	}
	if len(detail.Attempts) != 1 {
		t.Fatalf("want 1 attempt, got %d", len(detail.Attempts))
	}

	replayRes := env.adminReq(t, http.MethodPost, "/v1/events/"+eventID.String()+"/replay", nil)
	defer replayRes.Body.Close()
	if replayRes.StatusCode != http.StatusAccepted {
		body, _ := io.ReadAll(replayRes.Body)
		t.Fatalf("replay status=%d body=%s", replayRes.StatusCode, body)
	}
	if env.hub.dispatchCount() < 2 {
		t.Fatalf("replay should dispatch again, count=%d", env.hub.dispatchCount())
	}
	timeline, err := env.events.ListTimeline(ctx, eventID)
	if err != nil {
		t.Fatalf("list replay timeline: %v", err)
	}
	foundReplay := false
	for _, entry := range timeline {
		if entry.Type == "replay_requested" {
			foundReplay = true
		}
	}
	if !foundReplay {
		t.Fatal("manual replay should be recorded in the event timeline")
	}

	testRes := env.adminReq(t, http.MethodPost, "/v1/endpoints/demo-flow/test", nil)
	defer testRes.Body.Close()
	if testRes.StatusCode != http.StatusAccepted {
		body, _ := io.ReadAll(testRes.Body)
		t.Fatalf("test live status=%d body=%s", testRes.StatusCode, body)
	}

	eventsRes := env.adminReq(t, http.MethodGet, "/v1/endpoints/demo-flow/events", nil)
	defer eventsRes.Body.Close()
	var listed struct {
		Events []event.Event `json:"events"`
	}
	if err := json.NewDecoder(eventsRes.Body).Decode(&listed); err != nil {
		t.Fatalf("decode events: %v", err)
	}
	if len(listed.Events) < 2 {
		t.Fatalf("want at least ingest+test events, got %d", len(listed.Events))
	}

	delEvent := env.adminReq(t, http.MethodDelete, "/v1/events/"+eventID.String(), nil)
	defer delEvent.Body.Close()
	if delEvent.StatusCode != http.StatusNoContent && delEvent.StatusCode != http.StatusOK {
		t.Fatalf("delete event: %d", delEvent.StatusCode)
	}
	if _, err := env.events.GetByID(ctx, eventID); err != event.ErrNotFound {
		t.Fatalf("event should be deleted, err=%v", err)
	}

	inactive := false
	if _, err := env.endpoints.Update(ctx, created.Endpoint.ID, endpoint.UpdateInput{IsActive: &inactive}); err != nil {
		t.Fatalf("deactivate: %v", err)
	}
	inactiveIngest := env.publicReq(t, http.MethodPost, "/h/demo-flow", strings.NewReader(`{}`), nil)
	defer inactiveIngest.Body.Close()
	if inactiveIngest.StatusCode != http.StatusNotFound {
		t.Fatalf("inactive endpoint want 404, got %d", inactiveIngest.StatusCode)
	}

	delEp := env.adminReq(t, http.MethodDelete, "/v1/endpoints/"+created.Endpoint.ID.String(), nil)
	defer delEp.Body.Close()
	if delEp.StatusCode != http.StatusNoContent && delEp.StatusCode != http.StatusOK {
		t.Fatalf("delete endpoint: %d", delEp.StatusCode)
	}
}

func TestIngestInspectOnlyWhenForwardToEmpty(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name: "inspect",
		Slug: "inspect-only",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	res := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, strings.NewReader(`{"a":1}`), map[string]string{
		"Content-Type": "application/json",
	})
	defer res.Body.Close()
	if res.StatusCode != http.StatusAccepted {
		t.Fatalf("want 202, got %d", res.StatusCode)
	}
	var accepted struct {
		EventID string `json:"event_id"`
	}
	_ = json.NewDecoder(res.Body).Decode(&accepted)
	id, _ := uuid.Parse(accepted.EventID)
	stored, err := env.events.GetByID(ctx, id)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if stored.ForwardingStatus != event.StatusReceived {
		t.Fatalf("inspect-only want RECEIVED, got %s", stored.ForwardingStatus)
	}
	if stored.LastError == nil || !strings.Contains(*stored.LastError, "forward_to not set") {
		t.Fatalf("want forward_to last_error, got %v", stored.LastError)
	}
	if env.hub.dispatchCount() != 0 {
		t.Fatalf("inspect-only must not dispatch, count=%d", env.hub.dispatchCount())
	}
}

func TestIngestPayloadTooLarge(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "big",
		Slug:      "big-body",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	body := strings.Repeat("x", (1<<20)+1)
	res := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, strings.NewReader(body), nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("want 413, got %d", res.StatusCode)
	}
}

func TestReconnectFlushDispatchesPending(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "flush",
		Slug:      "flush-me",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	ev, err := env.events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"pending":1}`),
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}
	if err := env.events.MarkQueued(ctx, ev.ID, "no bridge clients connected"); err != nil {
		t.Fatalf("mark queued: %v", err)
	}

	env.hub.hasClients = true
	before := env.hub.dispatchCount()
	env.hub.onConnect(ep.Slug)
	if env.hub.dispatchCount() != before+1 {
		t.Fatalf("reconnect flush want +1 dispatch, before=%d after=%d", before, env.hub.dispatchCount())
	}
}

func TestPatchEndpoint(t *testing.T) {
	env := newTestEnv(t)
	createBody := `{"name":"patch-me","slug":"patch-slug","forward_to":"http://localhost:1/a"}`
	res := env.adminReq(t, http.MethodPost, "/v1/endpoints", strings.NewReader(createBody))
	defer res.Body.Close()
	var created struct {
		Endpoint endpoint.Endpoint `json:"endpoint"`
	}
	_ = json.NewDecoder(res.Body).Decode(&created)

	patch := `{"name":"patched","forward_to":"http://localhost:2/b"}`
	patchRes := env.adminReq(t, http.MethodPatch, "/v1/endpoints/"+created.Endpoint.ID.String(), strings.NewReader(patch))
	defer patchRes.Body.Close()
	if patchRes.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(patchRes.Body)
		t.Fatalf("patch status=%d body=%s", patchRes.StatusCode, body)
	}
	var updated struct {
		Endpoint endpoint.Endpoint `json:"endpoint"`
	}
	_ = json.NewDecoder(patchRes.Body).Decode(&updated)
	if updated.Endpoint.Name != "patched" || updated.Endpoint.ForwardTo != "http://localhost:2/b" {
		t.Fatalf("unexpected patch result: %+v", updated.Endpoint)
	}
}

func TestBridgeAuthRequiresValidToken(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "bridge",
		Slug:      "bridge-auth",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	bad := env.publicReq(t, http.MethodGet, "/v1/bridge?slug="+ep.Slug+"&token=wrong", nil, nil)
	defer bad.Body.Close()
	if bad.StatusCode != http.StatusUnauthorized {
		t.Fatalf("bad token want 401, got %d", bad.StatusCode)
	}

	missing := env.publicReq(t, http.MethodGet, "/v1/bridge?slug="+ep.Slug, nil, nil)
	defer missing.Body.Close()
	if missing.StatusCode != http.StatusBadRequest {
		t.Fatalf("missing token want 400, got %d", missing.StatusCode)
	}
}
