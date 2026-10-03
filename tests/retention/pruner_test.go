package retention_test

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/wireshed/wireshed/internal/retention"
)

type mockStore struct {
	deletedOlderThan       int64
	deletedAgeReceived     time.Duration
	deletedByRetention     int64
	globalHoursReceived    int
	maxHoursReceived       int
	emergencyDeleted       int64
	emergencyBatchReceived int
	excessLimitReceived    int
}

func (m *mockStore) DeleteOlderThan(ctx context.Context, age time.Duration) (int64, error) {
	m.deletedAgeReceived = age
	return m.deletedOlderThan, nil
}

func (m *mockStore) DeleteExpiredByEffectiveRetention(ctx context.Context, globalHours, maxHours int) (int64, error) {
	m.globalHoursReceived = globalHours
	m.maxHoursReceived = maxHours
	return m.deletedByRetention, nil
}

func (m *mockStore) EmergencyDeleteOldest(ctx context.Context, batchSize int) (int64, error) {
	m.emergencyBatchReceived = batchSize
	return m.emergencyDeleted, nil
}

func (m *mockStore) DeleteExcessEventsByEndpoint(ctx context.Context, defaultLimit int) (int64, error) {
	m.excessLimitReceived = defaultLimit
	return 0, nil
}

type mockConfig struct {
	values map[string]int
}

func (m *mockConfig) GetInt(ctx context.Context, key string, fallback int) int {
	if v, ok := m.values[key]; ok {
		return v
	}
	return fallback
}

type mockSizer struct {
	size int64
}

func (m *mockSizer) DatabaseSizeBytes(ctx context.Context) (int64, error) {
	return m.size, nil
}

func TestPrunerDynamicRetention(t *testing.T) {
	store := &mockStore{deletedByRetention: 5}
	cfg := &mockConfig{values: map[string]int{"retention_hours": 24, "max_db_size_mb": 400}}
	sizer := &mockSizer{size: 100 * 1024 * 1024}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	p := retention.New(store, cfg, sizer, logger)
	ctx := context.Background()
	p.PruneNow(ctx)

	if store.globalHoursReceived != 24 {
		t.Fatalf("expected 24h retention age, got %v", store.globalHoursReceived)
	}
	if store.maxHoursReceived != retention.DefaultMaxRetentionHours {
		t.Fatalf("expected default max retention hours %d, got %d", retention.DefaultMaxRetentionHours, store.maxHoursReceived)
	}
	if store.emergencyBatchReceived != 0 {
		t.Fatalf("expected no emergency delete when within size limit")
	}
}

func TestPrunerEmergencySizePrune(t *testing.T) {
	store := &mockStore{deletedOlderThan: 0, emergencyDeleted: 100}
	cfg := &mockConfig{values: map[string]int{"retention_hours": 72, "max_db_size_mb": 200}}
	sizer := &mockSizer{size: 250 * 1024 * 1024}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	p := retention.New(store, cfg, sizer, logger)
	ctx := context.Background()
	p.PruneNow(ctx)

	if store.emergencyBatchReceived != retention.EmergencyBatchSize {
		t.Fatalf("expected emergency prune batch %d, got %d", retention.EmergencyBatchSize, store.emergencyBatchReceived)
	}
}

func TestPrunerDeleteExcessEventsByEndpoint(t *testing.T) {
	store := &mockStore{}
	cfg := &mockConfig{values: map[string]int{"retention_hours": 72, "max_events_per_endpoint": 150}}
	sizer := &mockSizer{size: 10 * 1024 * 1024}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	p := retention.New(store, cfg, sizer, logger)
	ctx := context.Background()
	p.PruneNow(ctx)

	if store.excessLimitReceived != 150 {
		t.Fatalf("expected excess limit 150, got %d", store.excessLimitReceived)
	}
}

