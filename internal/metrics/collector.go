package metrics

import (
	"context"
	"fmt"
	"runtime"

	"github.com/jackc/pgx/v5/pgxpool"
)

type SystemMetrics struct {
	DatabaseSizeBytes   int64  `json:"database_size_bytes"`
	DatabaseSizePretty  string `json:"database_size_pretty"`
	TotalEvents         int64  `json:"total_events"`
	TotalEndpoints      int64  `json:"total_endpoints"`
	TotalUsers          int64  `json:"total_users"`
	HeapAllocBytes      uint64 `json:"heap_alloc_bytes"`
	NumGoroutines       int    `json:"num_goroutines"`
	ActiveWSConnections int    `json:"active_ws_connections"`
}

type Collector struct {
	pool    *pgxpool.Pool
	wsGauge func() int
}

func NewCollector(pool *pgxpool.Pool, wsGauge func() int) *Collector {
	if wsGauge == nil {
		wsGauge = func() int { return 0 }
	}
	return &Collector{
		pool:    pool,
		wsGauge: wsGauge,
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

func (c *Collector) Collect(ctx context.Context) (SystemMetrics, error) {
	var m SystemMetrics
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	m.HeapAllocBytes = mem.HeapAlloc
	m.NumGoroutines = runtime.NumGoroutine()
	m.ActiveWSConnections = c.wsGauge()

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
	return m, nil
}
