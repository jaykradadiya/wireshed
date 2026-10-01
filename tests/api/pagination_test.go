package api_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"

	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
)

func TestListEventsPagination(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	ep, err := env.endpoints.Create(ctx, endpoint.CreateInput{
		Name: "page",
		Slug: "page-slug",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	for i := 0; i < 3; i++ {
		_, err := env.events.CreateReceived(ctx, event.CreateInput{
			EndpointID:  ep.ID,
			Method:      "POST",
			Path:        "/h/" + ep.Slug,
			Headers:     map[string]string{},
			QueryParams: map[string]string{},
			RawBody:     []byte(fmt.Sprintf(`{"n":%d}`, i)),
		})
		if err != nil {
			t.Fatalf("create event %d: %v", i, err)
		}
	}

	page1 := env.adminReq(t, http.MethodGet, "/v1/endpoints/page-slug/events?limit=2&offset=0", nil)
	defer page1.Body.Close()
	var first struct {
		Events []event.Event `json:"events"`
	}
	if err := json.NewDecoder(page1.Body).Decode(&first); err != nil {
		t.Fatalf("decode page1: %v", err)
	}
	if len(first.Events) != 2 {
		t.Fatalf("want 2 events, got %d", len(first.Events))
	}

	page2 := env.adminReq(t, http.MethodGet, "/v1/endpoints/page-slug/events?limit=2&offset=2", nil)
	defer page2.Body.Close()
	var second struct {
		Events []event.Event `json:"events"`
	}
	if err := json.NewDecoder(page2.Body).Decode(&second); err != nil {
		t.Fatalf("decode page2: %v", err)
	}
	if len(second.Events) != 1 {
		t.Fatalf("want 1 event on page 2, got %d", len(second.Events))
	}
	if first.Events[0].ID == second.Events[0].ID {
		t.Fatal("pages should not overlap")
	}
}
