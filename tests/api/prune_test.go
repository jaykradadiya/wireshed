package api_test

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
)

func TestAdminPruneEndpoints(t *testing.T) {
	env := newTestEnv(t)

	// 1. Unauthenticated request to /v1/admin/prune must be rejected
	res := env.publicReq(t, http.MethodPost, "/v1/admin/prune", nil, nil)
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for unauthenticated admin prune, got %d", res.StatusCode)
	}

	// 2. Synchronous trigger with admin key
	syncRes := env.adminReq(t, http.MethodPost, "/v1/admin/prune", nil)
	if syncRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for admin prune, got %d", syncRes.StatusCode)
	}
	var syncData struct {
		Status              string `json:"status"`
		DeletedExcessEvents int64  `json:"deleted_excess_events"`
		EffectiveLimit      int    `json:"effective_limit"`
	}
	if err := json.NewDecoder(syncRes.Body).Decode(&syncData); err != nil {
		t.Fatalf("failed to decode sync response: %v", err)
	}
	if syncData.Status != "completed" {
		t.Fatalf("expected status completed, got %s", syncData.Status)
	}
	if syncData.EffectiveLimit != 100 {
		t.Fatalf("expected effective limit 100, got %d", syncData.EffectiveLimit)
	}

	// 3. Asynchronous trigger with admin key
	asyncRes := env.adminReq(t, http.MethodPost, "/v1/admin/prune?async=true", nil)
	if asyncRes.StatusCode != http.StatusAccepted {
		t.Fatalf("expected 202 Accepted for async admin prune, got %d", asyncRes.StatusCode)
	}
	var asyncData struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(asyncRes.Body).Decode(&asyncData); err != nil {
		t.Fatalf("failed to decode async response: %v", err)
	}
	if asyncData.Status != "triggered" {
		t.Fatalf("expected status triggered, got %s", asyncData.Status)
	}
}

func TestEndpointPruneAndPatchMaxStoredEvents(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()

	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name: "test-prune-endpoint",
	})
	if err != nil {
		t.Fatalf("failed to create endpoint: %v", err)
	}

	// 1. Update max_stored_events via PATCH
	patchBody := `{"max_stored_events": 50}`
	patchRes := env.adminReq(t, http.MethodPatch, "/v1/endpoints/"+ep.ID.String(), strings.NewReader(patchBody))
	if patchRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for patch endpoint, got %d", patchRes.StatusCode)
	}
	var patchData struct {
		Endpoint endpoint.Endpoint `json:"endpoint"`
	}
	if err := json.NewDecoder(patchRes.Body).Decode(&patchData); err != nil {
		t.Fatalf("failed to decode patch response: %v", err)
	}
	if patchData.Endpoint.MaxStoredEvents == nil || *patchData.Endpoint.MaxStoredEvents != 50 {
		t.Fatalf("expected max_stored_events = 50, got %+v", patchData.Endpoint.MaxStoredEvents)
	}

	// 2. Trigger per-endpoint prune with admin key
	pruneRes := env.adminReq(t, http.MethodPost, "/v1/endpoints/"+ep.ID.String()+"/prune", nil)
	if pruneRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for endpoint prune, got %d", pruneRes.StatusCode)
	}
	var pruneData struct {
		Status        string `json:"status"`
		DeletedEvents int64  `json:"deleted_events"`
	}
	if err := json.NewDecoder(pruneRes.Body).Decode(&pruneData); err != nil {
		t.Fatalf("failed to decode endpoint prune response: %v", err)
	}
	if pruneData.Status != "completed" {
		t.Fatalf("expected status completed, got %s", pruneData.Status)
	}
}
