package metrics_test

import (
	"context"
	"testing"

	"github.com/wireshed/wireshed/internal/metrics"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestMetricsCollection(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	collector := metrics.NewCollector(pool, func() int { return 4 })
	ctx := context.Background()

	m, err := collector.Collect(ctx)
	if err != nil {
		t.Fatalf("failed to collect metrics: %v", err)
	}

	if m.DatabaseSizeBytes <= 0 {
		t.Fatalf("expected positive database size, got %d", m.DatabaseSizeBytes)
	}
	if m.DatabaseSizePretty == "" {
		t.Fatalf("expected non-empty database size pretty string")
	}
	if m.ActiveWSConnections != 4 {
		t.Fatalf("expected 4 active ws connections, got %d", m.ActiveWSConnections)
	}
	if m.NumGoroutines <= 0 {
		t.Fatalf("expected positive num goroutines, got %d", m.NumGoroutines)
	}

	size, err := collector.DatabaseSizeBytes(ctx)
	if err != nil || size <= 0 {
		t.Fatalf("failed to get database size bytes: %v", err)
	}
}
