package api_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
)

func TestAdminEndpoints_StatsAndTotalAnalytics(t *testing.T) {
	env := newTestEnv(t)

	// Create endpoint
	ep, err := env.endpoints.Create(t.Context(), endpoint.CreateInput{
		Name:      "api-stats-ep",
		ForwardTo: "http://localhost:9000/webhook",
	})
	if err != nil {
		t.Fatalf("failed to create endpoint: %v", err)
	}

	// Create 2 events on ep:
	// Event 1: success
	ev1, err := env.events.CreateReceived(t.Context(), event.CreateInput{
		EndpointID: ep.ID,
		Method:     "POST",
		Path:       "/h/" + ep.Slug,
		RawBody:    []byte(`{"event":"test.one"}`),
	})
	if err != nil {
		t.Fatalf("failed to create ev1: %v", err)
	}
	_, _ = env.events.RecordAck(t.Context(), event.AckInput{
		EventID:        ev1.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     200,
		DurationMs:     25,
	})

	// Event 2: failed then re-dispatched successfully
	ev2, err := env.events.CreateReceived(t.Context(), event.CreateInput{
		EndpointID: ep.ID,
		Method:     "POST",
		Path:       "/h/" + ep.Slug,
		RawBody:    []byte(`{"event":"test.two"}`),
	})
	if err != nil {
		t.Fatalf("failed to create ev2: %v", err)
	}
	_, _ = env.events.RecordAck(t.Context(), event.AckInput{
		EventID:        ev2.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     502,
		Error:          "bad gateway",
		DurationMs:     10,
	})
	_, _ = env.events.RecordAck(t.Context(), event.AckInput{
		EventID:        ev2.ID,
		EndpointTarget: ep.ForwardTo,
		StatusCode:     200,
		DurationMs:     12,
	})

	// 1. Test GET /v1/admin/endpoints
	adminRes := env.adminReq(t, http.MethodGet, "/v1/admin/endpoints", nil)
	if adminRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK from /v1/admin/endpoints, got %d", adminRes.StatusCode)
	}

	var adminPayload struct {
		Endpoints []struct {
			ID    uuid.UUID           `json:"id"`
			Slug  string              `json:"slug"`
			Stats event.EndpointStats `json:"stats"`
		} `json:"endpoints"`
		TotalAnalytics event.EndpointStats `json:"total_analytics"`
	}
	if err := json.NewDecoder(adminRes.Body).Decode(&adminPayload); err != nil {
		t.Fatalf("failed to decode admin endpoints response: %v", err)
	}

	if len(adminPayload.Endpoints) == 0 {
		t.Fatalf("expected at least 1 endpoint in response")
	}

	found := false
	for _, e := range adminPayload.Endpoints {
		if e.ID == ep.ID {
			found = true
			if e.Stats.TotalEvents != 2 {
				t.Errorf("expected 2 total_events on endpoint, got %d", e.Stats.TotalEvents)
			}
			if e.Stats.TotalAttempts != 3 {
				t.Errorf("expected 3 total_attempts on endpoint, got %d", e.Stats.TotalAttempts)
			}
			if e.Stats.Forwarded != 2 {
				t.Errorf("expected 2 forwarded events on endpoint, got %d", e.Stats.Forwarded)
			}
			if e.Stats.Retriggered != 1 {
				t.Errorf("expected 1 retriggered on endpoint, got %d", e.Stats.Retriggered)
			}
			if e.Stats.SuccessRate != 100.0 {
				t.Errorf("expected 100%% success_rate on endpoint, got %.1f%%", e.Stats.SuccessRate)
			}
		}
	}
	if !found {
		t.Fatalf("endpoint %s not found in admin response", ep.ID)
	}

	// Verify TotalAnalytics aggregate
	if adminPayload.TotalAnalytics.TotalEvents < 2 {
		t.Errorf("expected TotalAnalytics.TotalEvents >= 2, got %d", adminPayload.TotalAnalytics.TotalEvents)
	}
	if adminPayload.TotalAnalytics.TotalAttempts < 3 {
		t.Errorf("expected TotalAnalytics.TotalAttempts >= 3, got %d", adminPayload.TotalAnalytics.TotalAttempts)
	}
	if adminPayload.TotalAnalytics.Forwarded < 2 {
		t.Errorf("expected TotalAnalytics.Forwarded >= 2, got %d", adminPayload.TotalAnalytics.Forwarded)
	}
	if adminPayload.TotalAnalytics.Retriggered < 1 {
		t.Errorf("expected TotalAnalytics.Retriggered >= 1, got %d", adminPayload.TotalAnalytics.Retriggered)
	}

	// 2. Test GET /v1/endpoints/:slug returns stats
	singleRes := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+ep.Slug, nil, nil)
	if singleRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK from /v1/endpoints/:slug, got %d", singleRes.StatusCode)
	}
	var singlePayload struct {
		Endpoint struct {
			ID    uuid.UUID           `json:"id"`
			Stats event.EndpointStats `json:"stats"`
		} `json:"endpoint"`
	}
	if err := json.NewDecoder(singleRes.Body).Decode(&singlePayload); err != nil {
		t.Fatalf("failed to decode single endpoint response: %v", err)
	}
	if singlePayload.Endpoint.Stats.TotalEvents != 2 {
		t.Errorf("expected 2 events in single endpoint response, got %d", singlePayload.Endpoint.Stats.TotalEvents)
	}
}
