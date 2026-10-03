package api_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
)

func TestIPRulesAPI_CRUDAndIngestEnforcement(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()

	// 1. Create an endpoint
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name:      "ip-rules-ep",
		ForwardTo: "http://localhost:9999/hook",
	})
	if err != nil {
		t.Fatalf("create endpoint: %v", err)
	}

	// 2. Initial rules should be empty
	getRes := env.adminReq(t, http.MethodGet, "/v1/endpoints/"+ep.ID.String()+"/ip-rules", nil)
	defer getRes.Body.Close()
	if getRes.StatusCode != http.StatusOK {
		t.Fatalf("get rules failed: %d", getRes.StatusCode)
	}
	var initRules struct {
		Rules []endpoint.IPRule `json:"rules"`
	}
	if err := json.NewDecoder(getRes.Body).Decode(&initRules); err != nil {
		t.Fatalf("decode init rules: %v", err)
	}
	if len(initRules.Rules) != 0 {
		t.Fatalf("expected 0 initial rules, got %d", len(initRules.Rules))
	}

	// 3. Set rules: allow 10.0.0.0/8, block 10.1.2.3/32
	putBody := `{"rules":[{"cidr":"10.0.0.0/8","action":"allow"},{"cidr":"10.1.2.3/32","action":"block"}]}`
	putRes := env.adminReq(t, http.MethodPut, "/v1/endpoints/"+ep.ID.String()+"/ip-rules", strings.NewReader(putBody))
	defer putRes.Body.Close()
	if putRes.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(putRes.Body)
		t.Fatalf("put rules failed: %d body=%s", putRes.StatusCode, body)
	}

	// 4. Verify rules are stored
	getRes2 := env.adminReq(t, http.MethodGet, "/v1/endpoints/"+ep.ID.String()+"/ip-rules", nil)
	defer getRes2.Body.Close()
	var updatedRules struct {
		Rules []endpoint.IPRule `json:"rules"`
	}
	if err := json.NewDecoder(getRes2.Body).Decode(&updatedRules); err != nil {
		t.Fatalf("decode updated rules: %v", err)
	}
	if len(updatedRules.Rules) != 2 {
		t.Fatalf("expected 2 rules, got %d", len(updatedRules.Rules))
	}

	// 5. Ingest test with disallowed IP (192.168.1.50) -> Must return 403
	disallowedRes := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, strings.NewReader(`{"hello":"world"}`), map[string]string{
		"X-Forwarded-For": "192.168.1.50",
	})
	defer disallowedRes.Body.Close()
	if disallowedRes.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for disallowed IP 192.168.1.50, got %d", disallowedRes.StatusCode)
	}

	// 6. Ingest test with explicitly blocked IP (10.1.2.3) -> Must return 403
	blockedRes := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, strings.NewReader(`{"hello":"world"}`), map[string]string{
		"X-Forwarded-For": "10.1.2.3",
	})
	defer blockedRes.Body.Close()
	if blockedRes.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for blocked IP 10.1.2.3, got %d", blockedRes.StatusCode)
	}

	// 7. Ingest test with allowed IP (10.0.0.42) -> Must succeed (200 or 202)
	allowedRes := env.publicReq(t, http.MethodPost, "/h/"+ep.Slug, strings.NewReader(`{"hello":"world"}`), map[string]string{
		"X-Forwarded-For": "10.0.0.42",
		"Content-Type":    "application/json",
	})
	defer allowedRes.Body.Close()
	if allowedRes.StatusCode != http.StatusAccepted && allowedRes.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(allowedRes.Body)
		t.Fatalf("expected 200/202 for allowed IP 10.0.0.42, got %d body=%s", allowedRes.StatusCode, body)
	}
}
