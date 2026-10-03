package feedback_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/feedback"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestFeedbackStore_CreateAndGetByID(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := feedback.NewStore(pool)
	ctx := context.Background()

	// 1. Create with valid input
	item, err := store.Create(ctx, feedback.CreateInput{
		Category:     feedback.CategoryBug,
		Title:        "UI glitch on safari",
		Description:  "The event list collapses incorrectly on mobile safari",
		Severity:     feedback.SeverityHigh,
		ContactEmail: "user@example.com",
		DeviceID:     "dev-12345",
		Metadata: map[string]any{
			"os":      "iOS",
			"browser": "Safari",
		},
	})
	if err != nil {
		t.Fatalf("failed to create feedback: %v", err)
	}

	if item.ID == uuid.Nil {
		t.Fatal("expected non-nil uuid for created item")
	}
	if item.Category != feedback.CategoryBug {
		t.Fatalf("expected category %s, got %s", feedback.CategoryBug, item.Category)
	}
	if item.Status != feedback.StatusOpen {
		t.Fatalf("expected default status %s, got %s", feedback.StatusOpen, item.Status)
	}
	if item.Severity != feedback.SeverityHigh {
		t.Fatalf("expected severity %s, got %s", feedback.SeverityHigh, item.Severity)
	}
	if item.ContactEmail != "user@example.com" {
		t.Fatalf("expected contact email user@example.com, got %s", item.ContactEmail)
	}
	if item.DeviceID != "dev-12345" {
		t.Fatalf("expected device id dev-12345, got %s", item.DeviceID)
	}
	if item.Metadata["os"] != "iOS" {
		t.Fatalf("expected metadata os=iOS, got %v", item.Metadata["os"])
	}

	// 2. GetByID
	fetched, err := store.GetByID(ctx, item.ID)
	if err != nil {
		t.Fatalf("failed to get feedback by ID: %v", err)
	}
	if fetched.ID != item.ID || fetched.Title != item.Title {
		t.Fatalf("mismatched fetched item: %+v vs %+v", fetched, item)
	}

	// 3. GetByID with non-existent ID
	_, err = store.GetByID(ctx, uuid.New())
	if !errors.Is(err, feedback.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for random uuid, got %v", err)
	}
}

func TestFeedbackStore_ListAndFilter(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := feedback.NewStore(pool)
	ctx := context.Background()

	// Seed 3 items
	b1, err := store.Create(ctx, feedback.CreateInput{
		Category:    feedback.CategoryBug,
		Title:       "Crash on websocket drop",
		Description: "Bridge drops connection randomly",
		Severity:    feedback.SeverityCritical,
	})
	if err != nil {
		t.Fatalf("seed b1: %v", err)
	}

	f1, err := store.Create(ctx, feedback.CreateInput{
		Category:    feedback.CategoryFeatureRequest,
		Title:       "Dark mode support",
		Description: "Please add dark theme toggle",
		Severity:    feedback.SeverityLow,
	})
	if err != nil {
		t.Fatalf("seed f1: %v", err)
	}

	b2, err := store.Create(ctx, feedback.CreateInput{
		Category:    feedback.CategoryBug,
		Title:       "Copy button broken",
		Description: "Clicking copy does not populate clipboard",
		Severity:    feedback.SeverityMedium,
	})
	if err != nil {
		t.Fatalf("seed b2: %v", err)
	}

	// List all
	items, total, err := store.List(ctx, feedback.ListFilter{Limit: 10})
	if err != nil {
		t.Fatalf("list all: %v", err)
	}
	if total != 3 || len(items) != 3 {
		t.Fatalf("expected total 3, got total=%d len=%d", total, len(items))
	}

	// Filter by Category = Bug
	bugItems, bugTotal, err := store.List(ctx, feedback.ListFilter{Category: feedback.CategoryBug, Limit: 10})
	if err != nil {
		t.Fatalf("list bugs: %v", err)
	}
	if bugTotal != 2 || len(bugItems) != 2 {
		t.Fatalf("expected 2 bugs, got total=%d len=%d", bugTotal, len(bugItems))
	}

	// Filter by search query
	searchItems, searchTotal, err := store.List(ctx, feedback.ListFilter{Search: "dark mode", Limit: 10})
	if err != nil {
		t.Fatalf("list search: %v", err)
	}
	if searchTotal != 1 || len(searchItems) != 1 || searchItems[0].ID != f1.ID {
		t.Fatalf("expected match on f1 for dark mode search, got total=%d", searchTotal)
	}

	// Pagination: limit 1, offset 1
	pageItems, pageTotal, err := store.List(ctx, feedback.ListFilter{Limit: 1, Offset: 1})
	if err != nil {
		t.Fatalf("list page: %v", err)
	}
	if pageTotal != 3 {
		t.Fatalf("expected total 3, got %d", pageTotal)
	}
	if len(pageItems) != 1 {
		t.Fatalf("expected page len 1, got %d", len(pageItems))
	}
	_ = b1
	_ = b2
}

func TestFeedbackStore_UpdateAndStats(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := feedback.NewStore(pool)
	ctx := context.Background()

	item, err := store.Create(ctx, feedback.CreateInput{
		Category:    feedback.CategoryBug,
		Title:       "Memory leak in bridge",
		Description: "Buffer grows unbounded",
		Severity:    feedback.SeverityHigh,
	})
	if err != nil {
		t.Fatalf("create item: %v", err)
	}

	// Initial stats
	stats, err := store.GetStats(ctx)
	if err != nil {
		t.Fatalf("get stats: %v", err)
	}
	if stats.Total != 1 || stats.Open != 1 || stats.Bugs != 1 {
		t.Fatalf("unexpected stats: %+v", stats)
	}

	// Update status & admin notes
	newStatus := feedback.StatusResolved
	newNotes := "Fixed in commit 1234abc"
	updated, err := store.Update(ctx, item.ID, feedback.UpdateInput{
		Status:     &newStatus,
		AdminNotes: &newNotes,
	})
	if err != nil {
		t.Fatalf("update feedback: %v", err)
	}
	if updated.Status != feedback.StatusResolved {
		t.Fatalf("expected status resolved, got %s", updated.Status)
	}
	if updated.AdminNotes != newNotes {
		t.Fatalf("expected admin notes %s, got %s", newNotes, updated.AdminNotes)
	}

	// Stats after resolve
	statsAfter, err := store.GetStats(ctx)
	if err != nil {
		t.Fatalf("get stats after: %v", err)
	}
	if statsAfter.Total != 1 || statsAfter.Open != 0 || statsAfter.Resolved != 1 {
		t.Fatalf("unexpected stats after resolve: %+v", statsAfter)
	}
}

func TestFeedbackStore_Delete(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := feedback.NewStore(pool)
	ctx := context.Background()

	item, err := store.Create(ctx, feedback.CreateInput{
		Category:    feedback.CategoryGeneral,
		Title:       "Nice tool",
		Description: "Great work on WireShed",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	// Delete
	if err := store.Delete(ctx, item.ID); err != nil {
		t.Fatalf("failed to delete: %v", err)
	}

	// Verify not found
	_, err = store.GetByID(ctx, item.ID)
	if !errors.Is(err, feedback.ErrNotFound) {
		t.Fatalf("expected ErrNotFound after deletion, got %v", err)
	}

	// Delete non-existent ID
	err = store.Delete(ctx, uuid.New())
	if !errors.Is(err, feedback.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for missing id delete, got %v", err)
	}
}
