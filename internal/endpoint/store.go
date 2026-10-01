package endpoint

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const secretPrefix = "ws_sec_"
const secretBytes = 24

var ErrNotFound = errors.New("endpoint not found")

type Endpoint struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Slug      string    `json:"slug"`
	SecretKey string    `json:"secret_key,omitempty"`
	ForwardTo string    `json:"forward_to"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
}

type CreateInput struct {
	Name      string
	Slug      string
	ForwardTo string
}

type UpdateInput struct {
	Name      *string
	ForwardTo *string
	IsActive  *bool
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Create(ctx context.Context, in CreateInput) (Endpoint, error) {
	slug := strings.TrimSpace(in.Slug)
	if slug == "" {
		slug = randomSlug()
	}
	secret, err := generateSecret()
	if err != nil {
		return Endpoint{}, err
	}
	ep := Endpoint{
		ID:        uuid.New(),
		Name:      strings.TrimSpace(in.Name),
		Slug:      slug,
		SecretKey: secret,
		ForwardTo: strings.TrimSpace(in.ForwardTo),
		IsActive:  true,
	}
	err = s.pool.QueryRow(ctx, `
		INSERT INTO webhook_endpoints (id, name, slug, secret_key, forward_to, is_active)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING created_at
	`, ep.ID, ep.Name, ep.Slug, ep.SecretKey, ep.ForwardTo, ep.IsActive).Scan(&ep.CreatedAt)
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to create endpoint: %w", err)
	}
	return ep, nil
}

func (s *Store) List(ctx context.Context) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, name, slug, forward_to, is_active, created_at
		FROM webhook_endpoints
		ORDER BY created_at DESC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed to list endpoints: %w", err)
	}
	defer rows.Close()
	out := make([]Endpoint, 0)
	for rows.Next() {
		var ep Endpoint
		if err := rows.Scan(&ep.ID, &ep.Name, &ep.Slug, &ep.ForwardTo, &ep.IsActive, &ep.CreatedAt); err != nil {
			return nil, fmt.Errorf("failed to scan endpoint: %w", err)
		}
		out = append(out, ep)
	}
	return out, rows.Err()
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (Endpoint, error) {
	var ep Endpoint
	err := s.pool.QueryRow(ctx, `
		SELECT id, name, slug, forward_to, is_active, created_at
		FROM webhook_endpoints WHERE id = $1
	`, id).Scan(&ep.ID, &ep.Name, &ep.Slug, &ep.ForwardTo, &ep.IsActive, &ep.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Endpoint{}, ErrNotFound
	}
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to get endpoint: %w", err)
	}
	return ep, nil
}

func (s *Store) GetBySlug(ctx context.Context, slug string) (Endpoint, error) {
	var ep Endpoint
	err := s.pool.QueryRow(ctx, `
		SELECT id, name, slug, secret_key, forward_to, is_active, created_at
		FROM webhook_endpoints WHERE slug = $1
	`, slug).Scan(&ep.ID, &ep.Name, &ep.Slug, &ep.SecretKey, &ep.ForwardTo, &ep.IsActive, &ep.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Endpoint{}, ErrNotFound
	}
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to get endpoint by slug: %w", err)
	}
	return ep, nil
}

func (s *Store) GetActiveBySlug(ctx context.Context, slug string) (Endpoint, error) {
	ep, err := s.GetBySlug(ctx, slug)
	if err != nil {
		return Endpoint{}, err
	}
	if !ep.IsActive {
		return Endpoint{}, ErrNotFound
	}
	return ep, nil
}

func (s *Store) Update(ctx context.Context, id uuid.UUID, in UpdateInput) (Endpoint, error) {
	ep, err := s.GetByID(ctx, id)
	if err != nil {
		return Endpoint{}, err
	}
	if in.Name != nil {
		ep.Name = strings.TrimSpace(*in.Name)
	}
	if in.ForwardTo != nil {
		ep.ForwardTo = strings.TrimSpace(*in.ForwardTo)
	}
	if in.IsActive != nil {
		ep.IsActive = *in.IsActive
	}
	_, err = s.pool.Exec(ctx, `
		UPDATE webhook_endpoints SET name = $2, forward_to = $3, is_active = $4 WHERE id = $1
	`, ep.ID, ep.Name, ep.ForwardTo, ep.IsActive)
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to update endpoint: %w", err)
	}
	return ep, nil
}

func (s *Store) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM webhook_endpoints WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("failed to delete endpoint: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func generateSecret() (string, error) {
	buf := make([]byte, secretBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("failed to generate secret: %w", err)
	}
	return secretPrefix + hex.EncodeToString(buf), nil
}

func randomSlug() string {
	buf := make([]byte, 5)
	_, _ = rand.Read(buf)
	return hex.EncodeToString(buf)
}
