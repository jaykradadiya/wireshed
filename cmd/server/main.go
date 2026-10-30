package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/wireshed/wireshed/internal/api"
	"github.com/wireshed/wireshed/internal/auth"
	"github.com/wireshed/wireshed/internal/bridge"
	"github.com/wireshed/wireshed/internal/config"
	"github.com/wireshed/wireshed/internal/database"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/internal/feedback"
	"github.com/wireshed/wireshed/internal/metrics"
	"github.com/wireshed/wireshed/internal/organization"
	"github.com/wireshed/wireshed/internal/retention"
	"github.com/wireshed/wireshed/internal/system"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load config", "error", err)
		os.Exit(1)
	}

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	pool, err := database.Open(ctx, cfg.DatabaseURL, cfg.PGMaxConns)
	if err != nil {
		logger.Error("failed to open database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	migrationsDir := os.Getenv("MIGRATIONS_DIR")
	if migrationsDir == "" {
		migrationsDir = "migrations"
	}
	if abs, err := filepath.Abs(migrationsDir); err == nil {
		migrationsDir = abs
	}
	if err := database.Migrate(ctx, pool, migrationsDir); err != nil {
		logger.Error("failed to migrate", "error", err)
		os.Exit(1)
	}

	endpointStore := endpoint.NewStore(pool)
	eventStore := event.NewStore(pool)
	authStore := auth.NewStore(pool, cfg.AdminAPIKey)
	systemStore := system.NewStore(pool)
	organizationStore := organization.NewStore(pool)
	feedbackStore := feedback.NewStore(pool)
	hub := bridge.NewHub(logger, cfg.WebOrigin)
	metricsCollector := metrics.NewCollector(pool, hub.ConnectionCount)

	evictor := event.NewEvictor(eventStore, logger, 5000)
	evictor.Start(ctx, 2)

	serverAPI := api.NewServer(api.Options{
		Endpoints:     endpointStore,
		Events:        eventStore,
		Users:         authStore,
		System:        systemStore,
		Metrics:       metricsCollector,
		Organizations: organizationStore,
		Feedback:      feedbackStore,
		Hub:           hub,
		Pinger:        pool,
		Logger:        logger,
		Evictor:       evictor,
		AdminKey:      cfg.AdminAPIKey,
		WebOrigin:      cfg.WebOrigin,
		PublicBase:     cfg.PublicBaseURL,
		TrustedProxies: cfg.TrustedProxies,
		MaxBodyBytes:   cfg.MaxBodyBytes,
	})

	pruner := retention.New(eventStore, systemStore, metricsCollector, logger)
	pruner.SetRateWindowPruner(endpointStore)
	go pruner.Run(ctx)
	go serverAPI.RunDeliveryScheduler(ctx)

	httpServer := &http.Server{
		Addr:         cfg.HTTPAddr,
		Handler:      serverAPI.Handler(),
		ReadTimeout:  cfg.ReadTimeout,
		WriteTimeout: cfg.WriteTimeout,
		IdleTimeout:  cfg.IdleTimeout,
	}

	go func() {
		logger.Info("server listening", "addr", cfg.HTTPAddr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("server failed", "error", err)
			cancel()
		}
	}()

	<-ctx.Done()
	logger.Info("shutting down")
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), cfg.ShutdownWait)
	defer shutdownCancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		logger.Error("failed to shutdown http server", "error", err)
	}
	hub.CloseAll()
	pool.Close()
	time.Sleep(100 * time.Millisecond)
	logger.Info("shutdown complete")
}
