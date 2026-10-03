package api_test

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
)

func TestDeadLetterAPI_ListRequeueAndDiscard(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()

	// 1. Create an endpoint
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "dlq-test-ep",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	// 2. Create an event
	ev, err := env.events.CreateReceived(ctx, event.CreateInput{
		EndpointID:  ep.ID,
		Method:      "POST",
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     []byte(`{"order":42}`),
		ContentType: "application/json",
	})
	if err != nil {
		t.Fatalf("create event: %v", err)
	}

	// 3. Mark event as dead lettered via 2 failed attempts
	_, _ = env.events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		Error:          "connection refused",
	})
	dead, err := env.events.RecordAck(ctx, event.AckInput{
		EventID:        ev.ID,
		EndpointTarget: ep.ForwardTo,
		Error:          "connection refused",
	})
	if err != nil {
		t.Fatalf("record ack: %v", err)
	}
	if dead.ForwardingStatus != event.StatusDeadLettered {
		t.Fatalf("expected status DEAD_LETTERED, got %s", dead.ForwardingStatus)
	}

	// 4. Test GET /v1/endpoints/{slug}/dead-letters (unauthenticated)
	unauthRes := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+ep.Slug+"/dead-letters", nil, nil)
	defer unauthRes.Body.Close()
	// endpoints without user/workspace require endpoint token or admin key or canMutateEndpoint
	// let's check with admin key:
	listRes := env.adminReq(t, http.MethodGet, "/v1/endpoints/"+ep.Slug+"/dead-letters", nil)
	defer listRes.Body.Close()
	if listRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for DLQ list, got %d", listRes.StatusCode)
	}
	var dlqList struct {
		Events []event.Event `json:"events"`
		Total  int           `json:"total"`
	}
	if err := json.NewDecoder(listRes.Body).Decode(&dlqList); err != nil {
		t.Fatalf("decode dlq list: %v", err)
	}
	if dlqList.Total != 1 || len(dlqList.Events) != 1 || dlqList.Events[0].ID != ev.ID {
		t.Fatalf("expected 1 dead-lettered event with id=%s, got total=%d", ev.ID, dlqList.Total)
	}

	// 5. Test POST /v1/endpoints/{slug}/dead-letters/requeue
	requeueBody := `{"event_ids":["` + ev.ID.String() + `"]}`
	requeueRes := env.adminReq(t, http.MethodPost, "/v1/endpoints/"+ep.Slug+"/dead-letters/requeue", strings.NewReader(requeueBody))
	defer requeueRes.Body.Close()
	if requeueRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for DLQ requeue, got %d", requeueRes.StatusCode)
	}
	var requeueResult struct {
		Requeued int64 `json:"requeued"`
	}
	if err := json.NewDecoder(requeueRes.Body).Decode(&requeueResult); err != nil {
		t.Fatalf("decode requeue: %v", err)
	}
	if requeueResult.Requeued != 1 {
		t.Fatalf("expected 1 event requeued, got %d", requeueResult.Requeued)
	}

	// Verify status is QUEUED after requeue
	requeuedEv, err := env.events.GetByID(ctx, ev.ID)
	if err != nil {
		t.Fatalf("get requeued event: %v", err)
	}
	if requeuedEv.ForwardingStatus != event.StatusQueued {
		t.Fatalf("expected status QUEUED after requeue, got %s", requeuedEv.ForwardingStatus)
	}

	// 6. Fail it again to dead-letter and test Discard
	_, _ = env.events.RecordAck(ctx, event.AckInput{EventID: ev.ID, EndpointTarget: ep.ForwardTo, Error: "fail 1"})
	_, _ = env.events.RecordAck(ctx, event.AckInput{EventID: ev.ID, EndpointTarget: ep.ForwardTo, Error: "fail 2"})

	discardBody := `{"event_ids":["` + ev.ID.String() + `"]}`
	discardRes := env.adminReq(t, http.MethodPost, "/v1/endpoints/"+ep.Slug+"/dead-letters/discard", strings.NewReader(discardBody))
	defer discardRes.Body.Close()
	if discardRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for DLQ discard, got %d", discardRes.StatusCode)
	}
	var discardResult struct {
		Discarded int64 `json:"discarded"`
	}
	if err := json.NewDecoder(discardRes.Body).Decode(&discardResult); err != nil {
		t.Fatalf("decode discard: %v", err)
	}
	if discardResult.Discarded != 1 {
		t.Fatalf("expected 1 event discarded, got %d", discardResult.Discarded)
	}

	// Verify DLQ count is now 0
	listAfterRes := env.adminReq(t, http.MethodGet, "/v1/endpoints/"+ep.Slug+"/dead-letters", nil)
	defer listAfterRes.Body.Close()
	var dlqListAfter struct {
		Events []event.Event `json:"events"`
		Total  int           `json:"total"`
	}
	_ = json.NewDecoder(listAfterRes.Body).Decode(&dlqListAfter)
	if dlqListAfter.Total != 0 {
		t.Fatalf("expected 0 dead letter events after discard, got %d", dlqListAfter.Total)
	}
}
