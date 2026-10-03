package metrics

import (
	"context"
	"fmt"
	"math"
	"runtime"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type EndpointVolumeMetric struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Slug       string `json:"slug"`
	EventCount int64  `json:"event_count"`
}

type SystemMetrics struct {
	// Database Footprint
	DatabaseSizeBytes  int64  `json:"database_size_bytes"`
	DatabaseSizePretty string `json:"database_size_pretty"`
	TotalEvents        int64  `json:"total_events"`
	TotalEndpoints     int64  `json:"total_endpoints"`
	TotalUsers         int64  `json:"total_users"`

	// Go Runtime & Concurrency
	HeapAllocBytes      uint64 `json:"heap_alloc_bytes"`
	GoSysBytes          uint64 `json:"go_sys_bytes"`
	NumGoroutines       int    `json:"num_goroutines"`
	ActiveWSConnections int    `json:"active_ws_connections"`
	NumCPU              int    `json:"num_cpu"`
	GoVersion           string `json:"go_version"`
	ServerUptimeSeconds int64  `json:"server_uptime_seconds"`
	GCPauseTotalMs      uint64 `json:"gc_pause_total_ms"`
	NumGC               uint32 `json:"num_gc"`

	// Host & Container Hardware Telemetry
	SystemTotalMemoryBytes uint64  `json:"system_total_memory_bytes"`
	SystemUsedMemoryBytes  uint64  `json:"system_used_memory_bytes"`
	SystemMemoryPercent    float64 `json:"system_memory_percent"`
	ProcessRSSBytes        uint64  `json:"process_rss_bytes"`
	CPUUsagePercent        float64 `json:"cpu_usage_percent"`
	DiskTotalBytes         uint64  `json:"disk_total_bytes"`
	DiskAvailableBytes     uint64  `json:"disk_available_bytes"`
	DiskUsedPercent        float64 `json:"disk_used_percent"`

	// Postgres Connection Pool
	PGPoolMaxConns      int32 `json:"pg_pool_max_conns"`
	PGPoolTotalConns    int32 `json:"pg_pool_total_conns"`
	PGPoolIdleConns     int32 `json:"pg_pool_idle_conns"`
	PGPoolAcquiredConns int32 `json:"pg_pool_acquired_conns"`

	// Ingress & Traffic (Last 24h)
	Events24h          int64  `json:"events_24h"`
	IngressBytes24h    int64  `json:"ingress_bytes_24h"`
	IngressBytesPretty string `json:"ingress_bytes_pretty"`

	// Webhook Delivery Pipeline Status
	StatusForwarded     int64   `json:"status_forwarded"`
	StatusFailed        int64   `json:"status_failed"`
	StatusQueued        int64   `json:"status_queued"`
	StatusDeadLettered  int64   `json:"status_dead_lettered"`
	DeliverySuccessRate float64 `json:"delivery_success_rate"`

	// Downstream Target Latency & Responses
	AvgDeliveryDurationMs int   `json:"avg_delivery_duration_ms"`
	P95DeliveryDurationMs int   `json:"p95_delivery_duration_ms"`
	Response2xx           int64 `json:"response_2xx"`
	Response4xx           int64 `json:"response_4xx"`
	Response5xx           int64 `json:"response_5xx"`

	// Fleet Leaderboard
	TopEndpoints []EndpointVolumeMetric `json:"top_endpoints"`
}

type Collector struct {
	pool      *pgxpool.Pool
	wsGauge   func() int
	startTime time.Time

	mu           sync.Mutex
	lastCPUTotal uint64
	lastCPUIdle  uint64
	lastCPUTime  time.Time
	lastCPUUsage float64
}

func NewCollector(pool *pgxpool.Pool, wsGauge func() int) *Collector {
	if wsGauge == nil {
		wsGauge = func() int { return 0 }
	}
	return &Collector{
		pool:      pool,
		wsGauge:   wsGauge,
		startTime: time.Now(),
	}
}

func (c *Collector) DatabaseSizeBytes(ctx context.Context) (int64, error) {
	var size int64
	err := c.pool.QueryRow(ctx, `SELECT pg_database_size(current_database())`).Scan(&size)
	if err != nil {
		return 0, fmt.Errorf("failed to query database size: %w", err)
	}
	return size, nil
}

func (c *Collector) sampleCPU() float64 {
	c.mu.Lock()
	defer c.mu.Unlock()

	now := time.Now()
	total, idle := getCPUTicks()
	if total == 0 {
		return c.lastCPUUsage
	}

	if c.lastCPUTotal == 0 || now.Sub(c.lastCPUTime) < 200*time.Millisecond {
		c.lastCPUTotal = total
		c.lastCPUIdle = idle
		c.lastCPUTime = now
		return c.lastCPUUsage
	}

	deltaTotal := total - c.lastCPUTotal
	deltaIdle := idle - c.lastCPUIdle

	c.lastCPUTotal = total
	c.lastCPUIdle = idle
	c.lastCPUTime = now

	if deltaTotal > 0 && deltaTotal >= deltaIdle {
		usage := float64(deltaTotal-deltaIdle) / float64(deltaTotal) * 100.0
		c.lastCPUUsage = math.Round(usage*10) / 10
	}
	return c.lastCPUUsage
}

func formatBytes(b uint64) string {
	const unit = 1024
	if b < unit {
		return fmt.Sprintf("%d B", b)
	}
	div, exp := uint64(unit), 0
	for n := b / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(b)/float64(div), "KMGTPE"[exp])
}

func (c *Collector) Collect(ctx context.Context) (SystemMetrics, error) {
	var m SystemMetrics

	// 1. Go Runtime Internals
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	m.HeapAllocBytes = mem.HeapAlloc
	m.GoSysBytes = mem.Sys
	m.GCPauseTotalMs = mem.PauseTotalNs / 1_000_000
	m.NumGC = mem.NumGC
	m.NumGoroutines = runtime.NumGoroutine()
	m.NumCPU = runtime.NumCPU()
	m.GoVersion = runtime.Version()
	m.ServerUptimeSeconds = int64(time.Since(c.startTime).Seconds())
	m.ActiveWSConnections = c.wsGauge()

	// 2. Host & Container Hardware Telemetry
	totMem, availMem := getHostMemory()
	rss := getProcessRSS()
	if rss == 0 {
		rss = mem.Sys
	}
	if totMem == 0 {
		totMem = mem.Sys * 4
		availMem = totMem - mem.Sys
	}
	usedMem := totMem - availMem
	m.SystemTotalMemoryBytes = totMem
	m.SystemUsedMemoryBytes = usedMem
	if totMem > 0 {
		m.SystemMemoryPercent = math.Round((float64(usedMem)/float64(totMem))*1000) / 10
	}
	m.ProcessRSSBytes = rss
	m.CPUUsagePercent = c.sampleCPU()

	totDisk, availDisk := getDiskUsage()
	m.DiskTotalBytes = totDisk
	m.DiskAvailableBytes = availDisk
	if totDisk > 0 {
		usedDisk := totDisk - availDisk
		m.DiskUsedPercent = math.Round((float64(usedDisk)/float64(totDisk))*1000) / 10
	}

	// 3. Postgres Connection Pool
	stat := c.pool.Stat()
	m.PGPoolMaxConns = stat.MaxConns()
	m.PGPoolTotalConns = stat.TotalConns()
	m.PGPoolIdleConns = stat.IdleConns()
	m.PGPoolAcquiredConns = stat.AcquiredConns()

	// 4. Primary Database Aggregates
	err := c.pool.QueryRow(ctx, `
		SELECT 
			pg_database_size(current_database()),
			pg_size_pretty(pg_database_size(current_database())),
			(SELECT COUNT(*) FROM webhook_events),
			(SELECT COUNT(*) FROM webhook_endpoints),
			(SELECT COUNT(*) FROM users)
	`).Scan(
		&m.DatabaseSizeBytes,
		&m.DatabaseSizePretty,
		&m.TotalEvents,
		&m.TotalEndpoints,
		&m.TotalUsers,
	)
	if err != nil {
		return m, fmt.Errorf("failed to collect database metrics: %w", err)
	}

	// 5. Ingress & Delivery Status Breakdown (non-fatal if empty/query error)
	var ingressBytes uint64
	_ = c.pool.QueryRow(ctx, `
		SELECT 
			COUNT(*) FILTER (WHERE forwarding_status = 'FORWARDED'),
			COUNT(*) FILTER (WHERE forwarding_status = 'FAILED'),
			COUNT(*) FILTER (WHERE forwarding_status IN ('QUEUED', 'RETRY_SCHEDULED')),
			COUNT(*) FILTER (WHERE forwarding_status = 'DEAD_LETTERED'),
			COUNT(*) FILTER (WHERE received_at >= NOW() - INTERVAL '24 hours'),
			COALESCE(SUM(LENGTH(raw_body)) FILTER (WHERE received_at >= NOW() - INTERVAL '24 hours'), 0)::bigint
		FROM webhook_events
	`).Scan(
		&m.StatusForwarded,
		&m.StatusFailed,
		&m.StatusQueued,
		&m.StatusDeadLettered,
		&m.Events24h,
		&m.IngressBytes24h,
	)
	if m.IngressBytes24h > 0 {
		ingressBytes = uint64(m.IngressBytes24h)
	}
	m.IngressBytesPretty = formatBytes(ingressBytes)

	attempted := m.StatusForwarded + m.StatusFailed + m.StatusDeadLettered
	if attempted > 0 {
		m.DeliverySuccessRate = math.Round((float64(m.StatusForwarded)/float64(attempted))*1000) / 10
	}

	// 6. Forwarding Latencies & Response Status Codes
	_ = c.pool.QueryRow(ctx, `
		SELECT 
			COALESCE(AVG(duration_ms), 0)::int,
			COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms), 0)::int,
			COUNT(*) FILTER (WHERE response_status >= 200 AND response_status < 300),
			COUNT(*) FILTER (WHERE response_status >= 400 AND response_status < 500),
			COUNT(*) FILTER (WHERE response_status >= 500 OR response_status IS NULL)
		FROM event_attempts
		WHERE attempted_at >= NOW() - INTERVAL '24 hours'
	`).Scan(
		&m.AvgDeliveryDurationMs,
		&m.P95DeliveryDurationMs,
		&m.Response2xx,
		&m.Response4xx,
		&m.Response5xx,
	)

	// 7. Top Active Endpoints (Last 24h)
	m.TopEndpoints = make([]EndpointVolumeMetric, 0)
	rows, err := c.pool.Query(ctx, `
		SELECT 
			e.id::text, 
			e.name, 
			e.slug, 
			COUNT(ev.id) AS event_count
		FROM webhook_endpoints e
		LEFT JOIN webhook_events ev ON ev.endpoint_id = e.id AND ev.received_at >= NOW() - INTERVAL '24 hours'
		GROUP BY e.id, e.name, e.slug
		ORDER BY event_count DESC, e.name ASC
		LIMIT 5
	`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var ep EndpointVolumeMetric
			if err := rows.Scan(&ep.ID, &ep.Name, &ep.Slug, &ep.EventCount); err == nil {
				m.TopEndpoints = append(m.TopEndpoints, ep)
			}
		}
	}

	return m, nil
}
