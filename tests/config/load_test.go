package config_test

import (
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/config"
)

func TestLoadDatabaseURLWins(t *testing.T) {
	t.Setenv("ADMIN_API_KEY", "k")
	t.Setenv("DATABASE_URL", "postgres://u:p@localhost:5432/db?sslmode=disable")
	t.Setenv("DB_HOST", "ignored")
	t.Setenv("DB_USER", "ignored")
	t.Setenv("DB_NAME", "ignored")
	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if cfg.DatabaseURL != "postgres://u:p@localhost:5432/db?sslmode=disable" {
		t.Fatalf("unexpected url: %s", cfg.DatabaseURL)
	}
}

func TestLoadFromDBParts(t *testing.T) {
	t.Setenv("ADMIN_API_KEY", "k")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DB_HOST", "db.example")
	t.Setenv("DB_PORT", "6543")
	t.Setenv("DB_USER", "wireshed")
	t.Setenv("DB_PASSWORD", "s3cret")
	t.Setenv("DB_NAME", "wireshed")
	t.Setenv("DB_SSLMODE", "require")
	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if !strings.Contains(cfg.DatabaseURL, "db.example:6543") {
		t.Fatalf("host/port missing: %s", cfg.DatabaseURL)
	}
	if !strings.Contains(cfg.DatabaseURL, "sslmode=require") {
		t.Fatalf("sslmode missing: %s", cfg.DatabaseURL)
	}
	if !strings.Contains(cfg.DatabaseURL, "s3cret") {
		t.Fatalf("password missing: %s", cfg.DatabaseURL)
	}
}

func TestLoadMissingDatabaseConfig(t *testing.T) {
	t.Setenv("ADMIN_API_KEY", "k")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DB_HOST", "")
	t.Setenv("DB_USER", "")
	t.Setenv("DB_NAME", "")
	_, err := config.Load()
	if err == nil {
		t.Fatal("expected error")
	}
	if !strings.Contains(err.Error(), "DATABASE_URL") {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestLoadRequiresAdminKey(t *testing.T) {
	t.Setenv("ADMIN_API_KEY", "")
	t.Setenv("DATABASE_URL", "postgres://u:p@localhost:5432/db?sslmode=disable")
	_, err := config.Load()
	if err == nil || !strings.Contains(err.Error(), "ADMIN_API_KEY") {
		t.Fatalf("unexpected error: %v", err)
	}
}
