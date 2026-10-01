package system_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/system"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestSystemConfigLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	store := system.NewStore(pool)
	ctx := context.Background()

	val := store.GetInt(ctx, system.ConfigRetentionHours, 72)
	if val != 72 {
		t.Fatalf("expected default retention hours 72, got %d", val)
	}

	if err := store.Set(ctx, system.ConfigRetentionHours, 48); err != nil {
		t.Fatalf("failed to update retention hours: %v", err)
	}

	updated := store.GetInt(ctx, system.ConfigRetentionHours, 72)
	if updated != 48 {
		t.Fatalf("expected updated retention hours 48, got %d", updated)
	}

	if err := store.Set(ctx, system.ConfigMaxDBSizeMB, 500); err != nil {
		t.Fatalf("failed to update max db size: %v", err)
	}

	maxMB := store.GetInt(ctx, system.ConfigMaxDBSizeMB, 400)
	if maxMB != 500 {
		t.Fatalf("expected 500 MB, got %d", maxMB)
	}

	configs, err := store.List(ctx)
	if err != nil {
		t.Fatalf("failed to list configs: %v", err)
	}
	if len(configs) < 2 {
		t.Fatalf("expected at least 2 configs, got %d", len(configs))
	}
}
