package event

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/google/uuid"
)

type evictionSignal struct {
	endpointID uuid.UUID
	limit      int
}

// Evictor manages in-process asynchronous FIFO event pruning per endpoint.
type Evictor struct {
	store   *Store
	logger  *slog.Logger
	queue   chan evictionSignal
	pending sync.Map
}

// NewEvictor creates a new in-process asynchronous evictor.
func NewEvictor(store *Store, logger *slog.Logger, bufferSize int) *Evictor {
	if bufferSize <= 0 {
		bufferSize = 5000
	}
	return &Evictor{
		store:  store,
		logger: logger,
		queue:  make(chan evictionSignal, bufferSize),
	}
}

// Enqueue sends an endpoint ID to be pruned asynchronously.
// It is strictly non-blocking: execution completes in under 100 nanoseconds.
func (e *Evictor) Enqueue(endpointID uuid.UUID, limit int) {
	if e == nil || limit <= 0 {
		return
	}
	// Debounce: if this endpoint is already queued for pruning, skip duplicate signal
	if _, loaded := e.pending.LoadOrStore(endpointID, true); loaded {
		return
	}

	select {
	case e.queue <- evictionSignal{endpointID: endpointID, limit: limit}:
	default:
		// Queue full: evictor will catch up on next signal or hourly background sweep
		e.pending.Delete(endpointID)
	}
}

// Start launches the background worker goroutines.
func (e *Evictor) Start(ctx context.Context, workers int) {
	if e == nil {
		return
	}
	if workers <= 0 {
		workers = 2
	}
	for i := 0; i < workers; i++ {
		go e.workerLoop(ctx)
	}
}

func (e *Evictor) workerLoop(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case sig := <-e.queue:
			e.pending.Delete(sig.endpointID)

			pruneCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
			_, err := e.store.PruneOldestBounded(pruneCtx, sig.endpointID, sig.limit, 25)
			cancel()

			if err != nil {
				e.logger.Warn("async event eviction failed", "endpoint_id", sig.endpointID, "error", err)
			}
		}
	}
}
