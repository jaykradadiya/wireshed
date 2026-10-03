package metrics_test

import (
	"context"
	"testing"
	"time"

	"github.com/wireshed/wireshed/internal/metrics"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestMetricsCollection_BasicAndSystemTelemetry(t *testing.T) {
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
	if m.NumCPU <= 0 {
		t.Fatalf("expected positive NumCPU, got %d", m.NumCPU)
	}
	if m.GoVersion == "" {
		t.Fatalf("expected non-empty GoVersion string")
	}
	if m.ServerUptimeSeconds < 0 {
		t.Fatalf("expected non-negative uptime, got %d", m.ServerUptimeSeconds)
	}
	if m.SystemTotalMemoryBytes == 0 {
		t.Fatalf("expected positive SystemTotalMemoryBytes")
	}
	if m.ProcessRSSBytes == 0 {
		t.Fatalf("expected positive ProcessRSSBytes")
	}
	if m.PGPoolTotalConns <= 0 {
		t.Fatalf("expected positive PGPoolTotalConns, got %d", m.PGPoolTotalConns)
	}

	size, err := collector.DatabaseSizeBytes(ctx)
	if err != nil || size <= 0 {
		t.Fatalf("failed to get database size bytes: %v", err)
	}
}

func TestMetricsCollection_ZeroStateCalculations(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	collector := metrics.NewCollector(pool, nil)
	ctx := context.Background()

	m, err := collector.Collect(ctx)
	if err != nil {
		t.Fatalf("failed to collect metrics on empty database: %v", err)
	}

	if m.TotalEvents != 0 {
		t.Fatalf("expected 0 total events, got %d", m.TotalEvents)
	}
	if m.Events24h != 0 {
		t.Fatalf("expected 0 24h events, got %d", m.Events24h)
	}
	if m.DeliverySuccessRate != 0.0 {
		t.Fatalf("expected 0.0 delivery success rate on empty state, got %f", m.DeliverySuccessRate)
	}
	if m.AvgDeliveryDurationMs != 0 {
		t.Fatalf("expected 0 avg delivery duration, got %d", m.AvgDeliveryDurationMs)
	}
	if m.P95DeliveryDurationMs != 0 {
		t.Fatalf("expected 0 p95 delivery duration, got %d", m.P95DeliveryDurationMs)
	}
	if len(m.TopEndpoints) != 0 {
		t.Fatalf("expected empty top endpoints, got %d", len(m.TopEndpoints))
	}
	if m.ActiveWSConnections != 0 {
		t.Fatalf("expected 0 ws connections for nil wsGauge, got %d", m.ActiveWSConnections)
	}
}

func TestMetricsCollection_IngressAndDeliveryPipeline(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	ctx := context.Background()

	// Seed endpoint A and B
	var epA, epB string
	err := pool.QueryRow(ctx, `
		INSERT INTO webhook_endpoints (name, slug, secret_key, forward_to)
		VALUES ('Primary Ingress', 'primary-ep', 'sec-123', 'http://127.0.0.1:9000')
		RETURNING id::text
	`).Scan(&epA)
	if err != nil {
		t.Fatalf("failed to insert endpoint A: %v", err)
	}

	err = pool.QueryRow(ctx, `
		INSERT INTO webhook_endpoints (name, slug, secret_key, forward_to)
		VALUES ('Secondary Ingress', 'secondary-ep', 'sec-456', 'http://127.0.0.1:9001')
		RETURNING id::text
	`).Scan(&epB)
	if err != nil {
		t.Fatalf("failed to insert endpoint B: %v", err)
	}

	// Insert recent events (within 24 hours) for epA
	insertEvent := func(epID, status string, receivedAt time.Time, rawBody string) string {
		var id string
		err := pool.QueryRow(ctx, `
			INSERT INTO webhook_events (endpoint_id, method, path, raw_body, forwarding_status, received_at)
			VALUES ($1, 'POST', '/webhook', $2, $3, $4)
			RETURNING id::text
		`, epID, rawBody, status, receivedAt).Scan(&id)
		if err != nil {
			t.Fatalf("failed to insert event: %v", err)
		}
		return id
	}

	now := time.Now()
	ev1 := insertEvent(epA, "FORWARDED", now.Add(-1*time.Hour), "{\"event\":\"one\"}")
	ev2 := insertEvent(epA, "FORWARDED", now.Add(-2*time.Hour), "{\"event\":\"two\"}")
	ev3 := insertEvent(epA, "FORWARDED", now.Add(-3*time.Hour), "{\"event\":\"three\"}")
	ev4 := insertEvent(epA, "FAILED", now.Add(-4*time.Hour), "{\"event\":\"four\"}")
	ev5 := insertEvent(epA, "DEAD_LETTERED", now.Add(-5*time.Hour), "{\"event\":\"five\"}")
	_ = insertEvent(epA, "QUEUED", now.Add(-30*time.Minute), "{\"event\":\"queued_1\"}")
	_ = insertEvent(epA, "RETRY_SCHEDULED", now.Add(-10*time.Minute), "{\"event\":\"queued_2\"}")

	// Insert backdated events (> 24 hours ago) for epB
	_ = insertEvent(epB, "FORWARDED", now.Add(-28*time.Hour), "{\"event\":\"old_1\"}")
	_ = insertEvent(epB, "FORWARDED", now.Add(-30*time.Hour), "{\"event\":\"old_2\"}")

	// Insert event attempts
	insertAttempt := func(eventID string, durationMs int, status *int) {
		_, err := pool.Exec(ctx, `
			INSERT INTO event_attempts (event_id, endpoint_target, duration_ms, response_status, attempted_at)
			VALUES ($1, 'http://127.0.0.1:9000', $2, $3, NOW())
		`, eventID, durationMs, status)
		if err != nil {
			t.Fatalf("failed to insert event attempt: %v", err)
		}
	}

	status200 := 200
	status201 := 201
	status404 := 404
	status500 := 500

	insertAttempt(ev1, 50, &status200)
	insertAttempt(ev2, 120, &status201)
	insertAttempt(ev3, 200, &status200)
	insertAttempt(ev4, 450, &status404)
	insertAttempt(ev5, 800, &status500)

	collector := metrics.NewCollector(pool, func() int { return 1 })
	m, err := collector.Collect(ctx)
	if err != nil {
		t.Fatalf("failed to collect metrics: %v", err)
	}

	// Total events across all time: 7 recent + 2 backdated = 9
	if m.TotalEvents != 9 {
		t.Fatalf("expected 9 total events, got %d", m.TotalEvents)
	}
	// Events within 24 hours: 7
	if m.Events24h != 7 {
		t.Fatalf("expected 7 24h events, got %d", m.Events24h)
	}
	// Status distributions
	if m.StatusForwarded != 5 {
		t.Fatalf("expected 5 forwarded events, got %d", m.StatusForwarded)
	}
	if m.StatusFailed != 1 {
		t.Fatalf("expected 1 failed event, got %d", m.StatusFailed)
	}
	if m.StatusDeadLettered != 1 {
		t.Fatalf("expected 1 dead-lettered event, got %d", m.StatusDeadLettered)
	}
	if m.StatusQueued != 2 {
		t.Fatalf("expected 2 queued/retry events, got %d", m.StatusQueued)
	}

	// Attempted = 5 forwarded + 1 failed + 1 dead_lettered = 7
	// DeliverySuccessRate = (5 / 7) * 100 = 71.4%
	if m.DeliverySuccessRate != 71.4 {
		t.Fatalf("expected 71.4%% delivery success rate, got %f", m.DeliverySuccessRate)
	}

	// Status codes
	if m.Response2xx != 3 {
		t.Fatalf("expected 3 2xx responses, got %d", m.Response2xx)
	}
	if m.Response4xx != 1 {
		t.Fatalf("expected 1 4xx response, got %d", m.Response4xx)
	}
	if m.Response5xx != 1 {
		t.Fatalf("expected 1 5xx response, got %d", m.Response5xx)
	}

	// Latency
	if m.AvgDeliveryDurationMs <= 0 {
		t.Fatalf("expected positive avg delivery duration, got %d", m.AvgDeliveryDurationMs)
	}
	if m.P95DeliveryDurationMs < m.AvgDeliveryDurationMs {
		t.Fatalf("expected p95 (%d) >= avg (%d)", m.P95DeliveryDurationMs, m.AvgDeliveryDurationMs)
	}

	// Top endpoints leaderboard: epA has 7 events, epB has 0 events in the last 24 hours
	if len(m.TopEndpoints) == 0 {
		t.Fatalf("expected non-empty top endpoints")
	}
	if m.TopEndpoints[0].ID != epA {
		t.Fatalf("expected epA (%s) to rank #1, got %s", epA, m.TopEndpoints[0].ID)
	}
	if m.TopEndpoints[0].EventCount != 7 {
		t.Fatalf("expected 7 events for top endpoint, got %d", m.TopEndpoints[0].EventCount)
	}
}

func TestMetricsCollection_DebounceCPU(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)

	collector := metrics.NewCollector(pool, nil)
	ctx := context.Background()

	m1, err := collector.Collect(ctx)
	if err != nil {
		t.Fatalf("failed to collect m1: %v", err)
	}

	m2, err := collector.Collect(ctx)
	if err != nil {
		t.Fatalf("failed to collect m2: %v", err)
	}

	if m1.CPUUsagePercent < 0 || m2.CPUUsagePercent < 0 {
		t.Fatalf("unexpected negative CPU usage")
	}
}
