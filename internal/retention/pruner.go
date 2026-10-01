package retention

import (
	"context"
	"log/slog"
	"time"

	"github.com/wireshed/wireshed/internal/event"
)

const (
	DefaultInterval = 60 * time.Minute
	DefaultAge      = 72 * time.Hour
)

type Pruner struct {
	store    *event.Store
	logger   *slog.Logger
	interval time.Duration
	age      time.Duration
}

func New(store *event.Store, logger *slog.Logger) *Pruner {
	return &Pruner{
		store:    store,
		logger:   logger,
		interval: DefaultInterval,
		age:      DefaultAge,
	}
}

func (p *Pruner) Run(ctx context.Context) {
	ticker := time.NewTicker(p.interval)
	defer ticker.Stop()
	p.prune(ctx)
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			p.prune(ctx)
		}
	}
}

func (p *Pruner) prune(ctx context.Context) {
	n, err := p.store.DeleteOlderThan(ctx, p.age)
	if err != nil {
		p.logger.Error("failed to prune events", "error", err)
		return
	}
	if n > 0 {
		p.logger.Info("pruned events", "deleted", n)
	}
}
