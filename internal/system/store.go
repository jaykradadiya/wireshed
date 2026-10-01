package system

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	ConfigRetentionHours     = "retention_hours"
	ConfigMaxDBSizeMB        = "max_db_size_mb"
	ConfigAnonRetentionHours = "anonymous_retention_hours"
)

var ErrConfigNotFound = errors.New("config key not found")

type ConfigItem struct {
	Key       string          `json:"key"`
	Value     json.RawMessage `json:"value"`
	UpdatedAt time.Time       `json:"updated_at"`
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Get(ctx context.Context, key string) (json.RawMessage, error) {
	var val json.RawMessage
	err := s.pool.QueryRow(ctx, `
		SELECT value FROM system_configs WHERE key = $1
	`, key).Scan(&val)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrConfigNotFound
		}
		return nil, fmt.Errorf("failed to get config %s: %w", key, err)
	}
	return val, nil
}

func (s *Store) GetInt(ctx context.Context, key string, fallback int) int {
	val, err := s.Get(ctx, key)
	if err != nil {
		return fallback
	}
	var intVal int
	if err := json.Unmarshal(val, &intVal); err == nil {
		return intVal
	}
	var strVal string
	if err := json.Unmarshal(val, &strVal); err == nil {
		if parsed, err := strconv.Atoi(strVal); err == nil {
			return parsed
		}
	}
	return fallback
}

func (s *Store) Set(ctx context.Context, key string, value any) error {
	raw, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("failed to marshal config %s: %w", key, err)
	}
	_, err = s.pool.Exec(ctx, `
		INSERT INTO system_configs (key, value, updated_at)
		VALUES ($1, $2, NOW())
		ON CONFLICT (key) DO UPDATE
		SET value = EXCLUDED.value, updated_at = NOW()
	`, key, raw)
	if err != nil {
		return fmt.Errorf("failed to set config %s: %w", key, err)
	}
	return nil
}

func (s *Store) List(ctx context.Context) (map[string]any, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT key, value FROM system_configs ORDER BY key ASC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed to list configs: %w", err)
	}
	defer rows.Close()
	result := make(map[string]any)
	for rows.Next() {
		var k string
		var raw json.RawMessage
		if err := rows.Scan(&k, &raw); err != nil {
			return nil, fmt.Errorf("failed to scan config: %w", err)
		}
		var parsed any
		if err := json.Unmarshal(raw, &parsed); err == nil {
			result[k] = parsed
		} else {
			result[k] = string(raw)
		}
	}
	return result, rows.Err()
}
