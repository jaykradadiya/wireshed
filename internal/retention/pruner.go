package retention

import (
	"context"
	"log/slog"
	"time"
)

const (
	DefaultInterval          = 60 * time.Minute
	DefaultAge               = 72 * time.Hour
	DefaultMaxDBSizeMB       = 400
	BytesPerMegabyte         = int64(1024 * 1024)
	EmergencyBatchSize       = 1000
	DefaultMaxRetentionHours = 720
)

type ConfigReader interface {
	GetInt(ctx context.Context, key string, fallback int) int
}

type SizeChecker interface {
	DatabaseSizeBytes(ctx context.Context) (int64, error)
}

type EventPruner interface {
	DeleteOlderThan(ctx context.Context, age time.Duration) (int64, error)
	DeleteExpiredByEffectiveRetention(ctx context.Context, globalHours, maxHours int) (int64, error)
	DeleteExcessEventsByEndpoint(ctx context.Context, defaultLimit int) (int64, error)
	EmergencyDeleteOldest(ctx context.Context, batchSize int) (int64, error)
}

type RateWindowPruner interface {
	PruneRateWindows(ctx context.Context, olderThan time.Duration) (int64, error)
}

type Pruner struct {
	store      EventPruner
	configs    ConfigReader
	sizer      SizeChecker
	logger     *slog.Logger
	ratePruner RateWindowPruner
	interval   time.Duration
}

func New(store EventPruner, configs ConfigReader, sizer SizeChecker, logger *slog.Logger) *Pruner {
	p := &Pruner{
		store:    store,
		configs:  configs,
		sizer:    sizer,
		logger:   logger,
		interval: DefaultInterval,
	}
	if rp, ok := store.(RateWindowPruner); ok {
		p.ratePruner = rp
	}
	return p
}

func (p *Pruner) SetRateWindowPruner(rp RateWindowPruner) {
	p.ratePruner = rp
}

func (p *Pruner) Run(ctx context.Context) {
	ticker := time.NewTicker(p.interval)
	defer ticker.Stop()
	p.PruneNow(ctx)
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			p.PruneNow(ctx)
		}
	}
}

func (p *Pruner) PruneNow(ctx context.Context) {
	retentionHours := 72
	maxRetentionHours := DefaultMaxRetentionHours
	maxEvents := 100
	if p.configs != nil {
		retentionHours = p.configs.GetInt(ctx, "retention_hours", 72)
		maxRetentionHours = p.configs.GetInt(ctx, "max_retention_hours", DefaultMaxRetentionHours)
		maxEvents = p.configs.GetInt(ctx, "max_events_per_endpoint", 100)
	}

	n, err := p.store.DeleteExpiredByEffectiveRetention(ctx, retentionHours, maxRetentionHours)
	if err != nil {
		p.logger.Error("failed to prune events by effective retention", "error", err)
	} else if n > 0 {
		p.logger.Info("pruned events by effective retention", "deleted", n, "global_age_hours", retentionHours)
	}

	deletedExcess, err := p.store.DeleteExcessEventsByEndpoint(ctx, maxEvents)
	if err != nil {
		p.logger.Error("failed to prune excess events by endpoint", "error", err)
	} else if deletedExcess > 0 {
		p.logger.Info("pruned excess events by endpoint", "deleted", deletedExcess, "max_events", maxEvents)
	}

	if p.ratePruner != nil {
		if prunedWindows, err := p.ratePruner.PruneRateWindows(ctx, 1*time.Hour); err != nil {
			p.logger.Error("failed to prune rate windows", "error", err)
		} else if prunedWindows > 0 {
			p.logger.Info("pruned old rate windows", "deleted", prunedWindows)
		}
	}

	if p.sizer != nil {
		maxMB := DefaultMaxDBSizeMB
		if p.configs != nil {
			maxMB = p.configs.GetInt(ctx, "max_db_size_mb", DefaultMaxDBSizeMB)
		}
		maxBytes := int64(maxMB) * BytesPerMegabyte
		size, err := p.sizer.DatabaseSizeBytes(ctx)
		if err == nil && size > maxBytes {
			p.logger.Warn("database exceeds size limit, running emergency prune", "size_bytes", size, "max_bytes", maxBytes)
			deleted, err := p.store.EmergencyDeleteOldest(ctx, EmergencyBatchSize)
			if err != nil {
				p.logger.Error("emergency prune failed", "error", err)
			} else {
				p.logger.Warn("emergency prune completed", "deleted", deleted)
			}
		}
	}
}
