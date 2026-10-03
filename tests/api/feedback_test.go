package api_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/feedback"
)

func TestFeedbackAPI_PublicCreateAndValidation(t *testing.T) {
	env := newTestEnv(t)

	// 1. Validation failure: missing title
	invalidReq := `{"category":"bug","description":"Something failed"}`
	res := env.publicReq(t, http.MethodPost, "/v1/feedback", strings.NewReader(invalidReq), nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for missing title, got %d", res.StatusCode)
	}

	// 2. Validation failure: missing description
	invalidReq2 := `{"category":"bug","title":"Something failed"}`
	res2 := env.publicReq(t, http.MethodPost, "/v1/feedback", strings.NewReader(invalidReq2), nil)
	defer res2.Body.Close()
	if res2.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for missing description, got %d", res2.StatusCode)
	}

	// 3. Successful anonymous submission
	validReq := `{"category":"bug","title":"Dropdown cut off","description":"The select menu is clipped on smaller screens","severity":"high","contact_email":"tester@example.com"}`
	res3 := env.publicReq(t, http.MethodPost, "/v1/feedback", strings.NewReader(validReq), nil)
	defer res3.Body.Close()
	if res3.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for valid feedback, got %d", res3.StatusCode)
	}

	var created feedback.FeedbackItem
	if err := json.NewDecoder(res3.Body).Decode(&created); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if created.Title != "Dropdown cut off" {
		t.Fatalf("expected title 'Dropdown cut off', got %s", created.Title)
	}
	if created.Category != feedback.CategoryBug {
		t.Fatalf("expected category bug, got %s", created.Category)
	}
	if created.Severity != feedback.SeverityHigh {
		t.Fatalf("expected severity high, got %s", created.Severity)
	}
	if created.Status != feedback.StatusOpen {
		t.Fatalf("expected status open, got %s", created.Status)
	}
}

func TestFeedbackAPI_AdminEndpointsAndLifecycle(t *testing.T) {
	env := newTestEnv(t)

	// 1. Public submission to populate
	createBody := `{"category":"feature","title":"Webhook export to s3","description":"Allow automatic forwarding to AWS S3","severity":"medium"}`
	createRes := env.publicReq(t, http.MethodPost, "/v1/feedback", strings.NewReader(createBody), nil)
	defer createRes.Body.Close()
	if createRes.StatusCode != http.StatusCreated {
		t.Fatalf("create feedback failed: %d", createRes.StatusCode)
	}
	var created feedback.FeedbackItem
	_ = json.NewDecoder(createRes.Body).Decode(&created)

	// 2. Unauthenticated admin list request must return 401
	unauthRes := env.publicReq(t, http.MethodGet, "/v1/admin/feedback", nil, nil)
	defer unauthRes.Body.Close()
	if unauthRes.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated admin feedback list, got %d", unauthRes.StatusCode)
	}

	// 3. Authenticated admin list
	adminListRes := env.adminReq(t, http.MethodGet, "/v1/admin/feedback?limit=10", nil)
	defer adminListRes.Body.Close()
	if adminListRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for admin list, got %d", adminListRes.StatusCode)
	}
	var listData struct {
		Items []feedback.FeedbackItem `json:"items"`
		Total int                     `json:"total"`
		Stats feedback.Stats          `json:"stats"`
	}
	if err := json.NewDecoder(adminListRes.Body).Decode(&listData); err != nil {
		t.Fatalf("failed to decode admin list: %v", err)
	}
	if listData.Total != 1 || len(listData.Items) != 1 {
		t.Fatalf("expected 1 item, got total=%d len=%d", listData.Total, len(listData.Items))
	}
	if listData.Stats.FeatureRequests != 1 {
		t.Fatalf("expected 1 feature request in stats, got %d", listData.Stats.FeatureRequests)
	}

	// 4. Admin Stats endpoint
	statsRes := env.adminReq(t, http.MethodGet, "/v1/admin/feedback/stats", nil)
	defer statsRes.Body.Close()
	if statsRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for admin stats, got %d", statsRes.StatusCode)
	}
	var stats feedback.Stats
	if err := json.NewDecoder(statsRes.Body).Decode(&stats); err != nil {
		t.Fatalf("failed to decode stats: %v", err)
	}
	if stats.Total != 1 || stats.Open != 1 {
		t.Fatalf("expected 1 total open item, got %+v", stats)
	}

	// 5. Update feedback status
	updateBody := `{"status":"in_progress","admin_notes":"Assigned to roadmap"}`
	updateRes := env.adminReq(t, http.MethodPatch, "/v1/admin/feedback/"+created.ID.String(), strings.NewReader(updateBody))
	defer updateRes.Body.Close()
	if updateRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for feedback patch, got %d", updateRes.StatusCode)
	}
	var updated feedback.FeedbackItem
	if err := json.NewDecoder(updateRes.Body).Decode(&updated); err != nil {
		t.Fatalf("failed to decode update: %v", err)
	}
	if updated.Status != feedback.StatusInProgress {
		t.Fatalf("expected status in_progress, got %s", updated.Status)
	}
	if updated.AdminNotes != "Assigned to roadmap" {
		t.Fatalf("expected updated admin notes, got %s", updated.AdminNotes)
	}

	// 6. Delete feedback
	delRes := env.adminReq(t, http.MethodDelete, "/v1/admin/feedback/"+created.ID.String(), nil)
	defer delRes.Body.Close()
	if delRes.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 No Content for delete, got %d", delRes.StatusCode)
	}

	// 7. Verify deletion via update 404
	delUpdateRes := env.adminReq(t, http.MethodPatch, "/v1/admin/feedback/"+created.ID.String(), strings.NewReader(updateBody))
	defer delUpdateRes.Body.Close()
	if delUpdateRes.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for deleted feedback update, got %d", delUpdateRes.StatusCode)
	}

	// 8. Delete non-existent ID
	delMissingRes := env.adminReq(t, http.MethodDelete, "/v1/admin/feedback/"+uuid.NewString(), nil)
	defer delMissingRes.Body.Close()
	if delMissingRes.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for missing feedback delete, got %d", delMissingRes.StatusCode)
	}
}
