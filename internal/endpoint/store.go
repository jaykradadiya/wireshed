package endpoint

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/netip"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	secretPrefix        = "ws_sec_"
	secretBytes         = 24
	VisibilityPublic    = "public"
	VisibilityPrivate   = "private"
	DefaultResponseCode = 202
	DefaultResponseBody = `{"status":"accepted"}`
	SlugPrefix          = "e_"
	SlugRandomBytes     = 32
	maxSlugInsertRetry  = 5
	MaxRetentionHours   = 720
)

var ErrNotFound = errors.New("endpoint not found")

const endpointColumns = `id, user_id, device_id, name, slug, secret_key, forward_to, visibility,
	       custom_response_code, custom_response_body, is_active, is_paused, maintenance_reason,
	       max_body_bytes, rate_limit_per_minute, response_mode, retention_hours, max_stored_events, retry_max_attempts,
	       retry_window_hours, retry_initial_delay_seconds, retry_backoff_multiplier, strict_ordering,
	       delivery_receiver_user_id, workspace_id, created_by_user_id, created_at`

type Endpoint struct {
	ID                     uuid.UUID         `json:"id"`
	UserID                 *uuid.UUID        `json:"user_id,omitempty"`
	DeviceID               string            `json:"device_id,omitempty"`
	Name                   string            `json:"name"`
	Slug                   string            `json:"slug"`
	SecretKey              string            `json:"secret_key,omitempty"`
	ForwardTo              string            `json:"forward_to"`
	Visibility             string            `json:"visibility"`
	CustomResponseCode     int               `json:"custom_response_code"`
	CustomResponseBody     string            `json:"custom_response_body"`
	IsActive               bool              `json:"is_active"`
	IsPaused               bool              `json:"is_paused"`
	MaintenanceReason      string            `json:"maintenance_reason,omitempty"`
	MaxBodyBytes           *int64            `json:"max_body_bytes,omitempty"`
	RateLimitPerMinute     *int              `json:"rate_limit_per_minute,omitempty"`
	ResponseMode           string            `json:"response_mode"`
	RetentionHours         *int              `json:"retention_hours,omitempty"`
	MaxStoredEvents        *int              `json:"max_stored_events,omitempty"`
	RetryMaxAttempts       int               `json:"retry_max_attempts"`
	RetryWindowHours       int               `json:"retry_window_hours"`
	RetryInitialDelaySecs  int               `json:"retry_initial_delay_seconds"`
	RetryBackoffMultiplier float64           `json:"retry_backoff_multiplier"`
	StrictOrdering         bool              `json:"strict_ordering"`
	DeliveryReceiverUserID *uuid.UUID        `json:"delivery_receiver_user_id,omitempty"`
	WorkspaceID            *uuid.UUID        `json:"workspace_id,omitempty"`
	CreatedByUserID        *uuid.UUID        `json:"created_by_user_id,omitempty"`
	CreatedAt              time.Time         `json:"created_at"`
}

type IPRule struct {
	ID     uuid.UUID `json:"id"`
	CIDR   string    `json:"cidr"`
	Action string    `json:"action"`
}

type CreateInput struct {
	Name               string
	Slug               string
	ForwardTo          string
	UserID             *uuid.UUID
	DeviceID           string
	Visibility         string
	CustomResponseCode int
	CustomResponseBody string
	WorkspaceID        *uuid.UUID
	CreatedByUserID    *uuid.UUID
}

type UpdateInput struct {
	Name                   *string
	ForwardTo              *string
	IsActive               *bool
	Visibility             *string
	CustomResponseCode     *int
	CustomResponseBody     *string
	IsPaused               *bool
	MaintenanceReason      *string
	MaxBodyBytes           *int64
	RateLimitPerMinute     *int
	ResponseMode           *string
	RetentionHours         *int
	MaxStoredEvents        *int
	RetryMaxAttempts       *int
	RetryWindowHours       *int
	RetryInitialDelaySecs  *int
	RetryBackoffMultiplier *float64
	StrictOrdering         *bool
	DeliveryReceiverUserID *uuid.UUID
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Create(ctx context.Context, in CreateInput) (Endpoint, error) {
	slug := strings.TrimSpace(in.Slug)
	autoSlug := slug == ""
	if autoSlug {
		var err error
		slug, err = GenerateSlug()
		if err != nil {
			return Endpoint{}, err
		}
	}
	secret, err := generateSecret()
	if err != nil {
		return Endpoint{}, err
	}
	vis := in.Visibility
	if vis != VisibilityPrivate {
		vis = VisibilityPublic
	}
	code := in.CustomResponseCode
	if code <= 0 {
		code = DefaultResponseCode
	}
	body := in.CustomResponseBody
	if body == "" {
		body = DefaultResponseBody
	}
	ep := Endpoint{
		ID:                     uuid.New(),
		UserID:                 in.UserID,
		DeviceID:               strings.TrimSpace(in.DeviceID),
		Name:                   strings.TrimSpace(in.Name),
		Slug:                   slug,
		SecretKey:              secret,
		ForwardTo:              strings.TrimSpace(in.ForwardTo),
		Visibility:             vis,
		CustomResponseCode:     code,
		CustomResponseBody:     body,
		IsActive:               true,
		ResponseMode:           "immediate",
		RetryMaxAttempts:       2,
		RetryWindowHours:       24,
		RetryInitialDelaySecs:  60,
		RetryBackoffMultiplier: 2,
		DeliveryReceiverUserID: in.UserID,
		WorkspaceID:            in.WorkspaceID,
		CreatedByUserID:        in.CreatedByUserID,
	}

	for attempt := 0; attempt < maxSlugInsertRetry; attempt++ {
		err = s.pool.QueryRow(ctx, `
			INSERT INTO webhook_endpoints (
				id, user_id, device_id, name, slug, secret_key, forward_to,
				visibility, custom_response_code, custom_response_body, is_active, delivery_receiver_user_id,
				workspace_id, created_by_user_id
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
			RETURNING created_at
		`, ep.ID, ep.UserID, nullIfEmpty(ep.DeviceID), ep.Name, ep.Slug, ep.SecretKey, ep.ForwardTo,
			ep.Visibility, ep.CustomResponseCode, ep.CustomResponseBody, ep.IsActive, ep.DeliveryReceiverUserID,
			ep.WorkspaceID, ep.CreatedByUserID).Scan(&ep.CreatedAt)
		if err == nil {
			return ep, nil
		}
		if autoSlug && isUniqueViolation(err) {
			newSlug, genErr := GenerateSlug()
			if genErr != nil {
				return Endpoint{}, genErr
			}
			ep.Slug = newSlug
			continue
		}
		return Endpoint{}, fmt.Errorf("failed to create endpoint: %w", err)
	}
	return Endpoint{}, fmt.Errorf("failed to create endpoint: %w", err)
}

func (s *Store) List(ctx context.Context) ([]Endpoint, error) {
	return s.ListAll(ctx)
}

func (s *Store) ListAll(ctx context.Context) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints
		ORDER BY created_at DESC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed to list all endpoints: %w", err)
	}
	defer rows.Close()
	return scanEndpoints(rows)
}

func (s *Store) ListByUser(ctx context.Context, userID uuid.UUID) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints
		WHERE user_id = $1
		ORDER BY created_at DESC
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to list endpoints by user: %w", err)
	}
	defer rows.Close()
	return scanEndpoints(rows)
}

func (s *Store) ListByDevice(ctx context.Context, deviceID string) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints
		WHERE device_id = $1 AND user_id IS NULL
		ORDER BY created_at DESC
	`, deviceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list endpoints by device: %w", err)
	}
	defer rows.Close()
	return scanEndpoints(rows)
}

func (s *Store) ListByUserAndDevice(ctx context.Context, userID uuid.UUID, deviceID string) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints
		WHERE user_id = $1 OR (user_id IS NULL AND device_id = $2)
		ORDER BY created_at DESC
	`, userID, deviceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list endpoints by user and device: %w", err)
	}
	defer rows.Close()
	return scanEndpoints(rows)
}

func (s *Store) ListByWorkspace(ctx context.Context, workspaceID uuid.UUID) ([]Endpoint, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints
		WHERE workspace_id = $1
		ORDER BY created_at DESC
	`, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to list endpoints by workspace: %w", err)
	}
	defer rows.Close()
	return scanEndpoints(rows)
}

func (s *Store) ClaimDeviceEndpoints(ctx context.Context, deviceID string, userID uuid.UUID, workspaceID *uuid.UUID) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		UPDATE webhook_endpoints
		SET user_id = $2,
		    workspace_id = COALESCE($3, workspace_id),
		    created_by_user_id = COALESCE(created_by_user_id, $2),
		    delivery_receiver_user_id = COALESCE(delivery_receiver_user_id, $2)
		WHERE device_id = $1 AND user_id IS NULL
	`, deviceID, userID, workspaceID)
	if err != nil {
		return 0, fmt.Errorf("failed to claim device endpoints: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (Endpoint, error) {
	ep, err := scanEndpoint(s.pool.QueryRow(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints WHERE id = $1
	`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return Endpoint{}, ErrNotFound
	}
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to get endpoint: %w", err)
	}
	return ep, nil
}

func (s *Store) GetBySlug(ctx context.Context, slug string) (Endpoint, error) {
	ep, err := scanEndpoint(s.pool.QueryRow(ctx, `
		SELECT `+endpointColumns+`
		FROM webhook_endpoints WHERE slug = $1
	`, slug))
	if errors.Is(err, pgx.ErrNoRows) {
		return Endpoint{}, ErrNotFound
	}
	if err != nil {
		return Endpoint{}, fmt.Errorf("failed to get endpoint by slug: %w", err)
	}
	return ep, nil
}

// IngestTarget is everything needed to decide whether to accept a webhook.
type IngestTarget struct {
	Endpoint Endpoint
	IPRules  []IPRule
	// DefaultMaxEvents is the raw system setting, or nil when it is not set.
	DefaultMaxEvents json.RawMessage
}

// GetForIngest loads an active endpoint, its IP rules and the default event
// limit in one query. Nothing is cached, so pausing an endpoint or blocking an
// address applies to the next webhook.
func (s *Store) GetForIngest(ctx context.Context, slug, maxEventsKey string) (IngestTarget, error) {
	var rules, maxEvents []byte
	row := s.pool.QueryRow(ctx, `
		SELECT `+endpointColumns+`,
		       (SELECT jsonb_agg(jsonb_build_object('id', r.id, 'cidr', r.cidr::text, 'action', r.action))
		        FROM endpoint_ip_rules r WHERE r.endpoint_id = webhook_endpoints.id),
		       (SELECT c.value FROM system_configs c WHERE c.key = $2)
		FROM webhook_endpoints WHERE slug = $1
	`, slug, maxEventsKey)
	ep, err := scanEndpoint(row, &rules, &maxEvents)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !ep.IsActive) {
		return IngestTarget{}, ErrNotFound
	}
	if err != nil {
		return IngestTarget{}, fmt.Errorf("failed to get endpoint for ingest: %w", err)
	}
	target := IngestTarget{Endpoint: ep, DefaultMaxEvents: maxEvents}
	if len(rules) > 0 {
		if err := json.Unmarshal(rules, &target.IPRules); err != nil {
			return IngestTarget{}, fmt.Errorf("failed to read endpoint ip rules: %w", err)
		}
	}
	return target, nil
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
	if in.Visibility != nil {
		if *in.Visibility == VisibilityPrivate {
			ep.Visibility = VisibilityPrivate
		} else {
			ep.Visibility = VisibilityPublic
		}
	}
	if in.CustomResponseCode != nil && *in.CustomResponseCode > 0 {
		ep.CustomResponseCode = *in.CustomResponseCode
	}
	if in.CustomResponseBody != nil {
		ep.CustomResponseBody = *in.CustomResponseBody
	}
	if in.IsPaused != nil {
		ep.IsPaused = *in.IsPaused
	}
	if in.MaintenanceReason != nil {
		ep.MaintenanceReason = strings.TrimSpace(*in.MaintenanceReason)
	}
	if in.MaxBodyBytes != nil {
		ep.MaxBodyBytes = in.MaxBodyBytes
	}
	if in.RateLimitPerMinute != nil {
		ep.RateLimitPerMinute = in.RateLimitPerMinute
	}
	if in.ResponseMode != nil && (*in.ResponseMode == "immediate" || *in.ResponseMode == "wait_for_forward") {
		ep.ResponseMode = *in.ResponseMode
	}
	if in.RetentionHours != nil {
		hours := *in.RetentionHours
		if hours > MaxRetentionHours {
			hours = MaxRetentionHours
		}
		ep.RetentionHours = &hours
	}
	if in.MaxStoredEvents != nil {
		if *in.MaxStoredEvents <= 0 {
			ep.MaxStoredEvents = nil
		} else {
			events := *in.MaxStoredEvents
			ep.MaxStoredEvents = &events
		}
	}
	if in.RetryMaxAttempts != nil && *in.RetryMaxAttempts >= 1 {
		ep.RetryMaxAttempts = *in.RetryMaxAttempts
	}
	if in.RetryWindowHours != nil && *in.RetryWindowHours >= 1 {
		ep.RetryWindowHours = *in.RetryWindowHours
	}
	if in.RetryInitialDelaySecs != nil && *in.RetryInitialDelaySecs >= 1 {
		ep.RetryInitialDelaySecs = *in.RetryInitialDelaySecs
	}
	if in.RetryBackoffMultiplier != nil && *in.RetryBackoffMultiplier >= 1 {
		ep.RetryBackoffMultiplier = *in.RetryBackoffMultiplier
	}
	if in.StrictOrdering != nil {
		ep.StrictOrdering = *in.StrictOrdering
	}
	if in.DeliveryReceiverUserID != nil {
		ep.DeliveryReceiverUserID = in.DeliveryReceiverUserID
	}
	_, err = s.pool.Exec(ctx, `
		UPDATE webhook_endpoints
		SET name = $2, forward_to = $3, is_active = $4, visibility = $5,
		    custom_response_code = $6, custom_response_body = $7, is_paused = $8,
		    maintenance_reason = $9, max_body_bytes = $10, rate_limit_per_minute = $11,
		    response_mode = $12, retention_hours = $13, max_stored_events = $14, retry_max_attempts = $15,
		    retry_window_hours = $16, retry_initial_delay_seconds = $17,
		    retry_backoff_multiplier = $18, strict_ordering = $19, delivery_receiver_user_id = $20
		WHERE id = $1
	`, ep.ID, ep.Name, ep.ForwardTo, ep.IsActive, ep.Visibility, ep.CustomResponseCode, ep.CustomResponseBody,
		ep.IsPaused, nullIfEmpty(ep.MaintenanceReason), ep.MaxBodyBytes, ep.RateLimitPerMinute, ep.ResponseMode,
		ep.RetentionHours, ep.MaxStoredEvents, ep.RetryMaxAttempts, ep.RetryWindowHours, ep.RetryInitialDelaySecs,
		ep.RetryBackoffMultiplier, ep.StrictOrdering, ep.DeliveryReceiverUserID)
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

// PermitsIP applies endpoint CIDR rules. Explicit blocks always win; when one
// or more allow rules exist, an address must match an allow rule as well.
// PermitsIP applies IP rules to an address. A matching block rule always wins;
// if any allow rule exists, the address must match one of them.
func PermitsIP(rules []IPRule, ip string) bool {
	addr, err := netip.ParseAddr(strings.TrimSpace(ip))
	if err != nil {
		return false
	}
	addr = addr.Unmap()
	hasAllow, allowed := false, false
	for _, rule := range rules {
		prefix, err := netip.ParsePrefix(rule.CIDR)
		if err != nil {
			continue
		}
		if rule.Action == "allow" {
			hasAllow = true
		}
		if !prefix.Contains(addr) {
			continue
		}
		if rule.Action == "block" {
			return false
		}
		if rule.Action == "allow" {
			allowed = true
		}
	}
	return !hasAllow || allowed
}

func (s *Store) ReplaceIPRules(ctx context.Context, endpointID uuid.UUID, rules []IPRule) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `DELETE FROM endpoint_ip_rules WHERE endpoint_id = $1`, endpointID); err != nil {
		return err
	}
	for _, rule := range rules {
		prefix, err := netip.ParsePrefix(strings.TrimSpace(rule.CIDR))
		if err != nil {
			return fmt.Errorf("invalid CIDR %q", rule.CIDR)
		}
		if rule.Action != "allow" && rule.Action != "block" {
			return fmt.Errorf("invalid IP rule action")
		}
		if _, err := tx.Exec(ctx, `INSERT INTO endpoint_ip_rules (endpoint_id, cidr, action) VALUES ($1, $2, $3)`, endpointID, prefix.String(), rule.Action); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (s *Store) ListIPRules(ctx context.Context, endpointID uuid.UUID) ([]IPRule, error) {
	rows, err := s.pool.Query(ctx, `SELECT id, cidr::text, action FROM endpoint_ip_rules WHERE endpoint_id = $1 ORDER BY created_at`, endpointID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	rules := make([]IPRule, 0)
	for rows.Next() {
		var rule IPRule
		if err := rows.Scan(&rule.ID, &rule.CIDR, &rule.Action); err != nil {
			return nil, err
		}
		rules = append(rules, rule)
	}
	return rules, rows.Err()
}

// ConsumeRateLimit atomically records one request in the current minute.
// It returns true when the request remains within the supplied limit.
func (s *Store) ConsumeRateLimit(ctx context.Context, endpointID uuid.UUID, limit int) (bool, error) {
	if limit <= 0 {
		return true, nil
	}
	var count int
	err := s.pool.QueryRow(ctx, `
		INSERT INTO endpoint_rate_windows (endpoint_id, window_started_at, request_count)
		VALUES ($1, date_trunc('minute', NOW()), 1)
		ON CONFLICT (endpoint_id, window_started_at) DO UPDATE
		SET request_count = endpoint_rate_windows.request_count + 1
		RETURNING request_count
	`, endpointID).Scan(&count)
	if err != nil {
		return false, fmt.Errorf("failed to consume endpoint rate limit: %w", err)
	}
	return count <= limit, nil
}

// PruneRateWindows deletes rate limiting windows older than olderThan.
func (s *Store) PruneRateWindows(ctx context.Context, olderThan time.Duration) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM endpoint_rate_windows
		WHERE window_started_at < NOW() - $1::interval
	`, fmt.Sprintf("%d seconds", int(olderThan.Seconds())))
	if err != nil {
		return 0, fmt.Errorf("failed to prune endpoint rate windows: %w", err)
	}
	return tag.RowsAffected(), nil
}

func scanEndpoint(row pgx.Row, extra ...any) (Endpoint, error) {
	var ep Endpoint
	var devID, maintenanceReason *string
	dest := []any{
		&ep.ID, &ep.UserID, &devID, &ep.Name, &ep.Slug, &ep.SecretKey, &ep.ForwardTo,
		&ep.Visibility, &ep.CustomResponseCode, &ep.CustomResponseBody, &ep.IsActive, &ep.IsPaused, &maintenanceReason,
		&ep.MaxBodyBytes, &ep.RateLimitPerMinute, &ep.ResponseMode, &ep.RetentionHours, &ep.MaxStoredEvents, &ep.RetryMaxAttempts,
		&ep.RetryWindowHours, &ep.RetryInitialDelaySecs, &ep.RetryBackoffMultiplier, &ep.StrictOrdering,
		&ep.DeliveryReceiverUserID, &ep.WorkspaceID, &ep.CreatedByUserID, &ep.CreatedAt,
	}
	if err := row.Scan(append(dest, extra...)...); err != nil {
		return Endpoint{}, err
	}
	if devID != nil {
		ep.DeviceID = *devID
	}
	if maintenanceReason != nil {
		ep.MaintenanceReason = *maintenanceReason
	}
	return ep, nil
}

func scanEndpoints(rows pgx.Rows) ([]Endpoint, error) {
	out := make([]Endpoint, 0)
	for rows.Next() {
		ep, err := scanEndpoint(rows)
		if err != nil {
			return nil, fmt.Errorf("failed to scan endpoint: %w", err)
		}
		out = append(out, ep)
	}
	return out, rows.Err()
}

func generateSecret() (string, error) {
	buf := make([]byte, secretBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("failed to generate secret: %w", err)
	}
	return secretPrefix + hex.EncodeToString(buf), nil
}

func GenerateSlug() (string, error) {
	buf := make([]byte, SlugRandomBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("failed to generate secure random slug: %w", err)
	}
	return SlugPrefix + base64.RawURLEncoding.EncodeToString(buf), nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "23505"
	}
	return false
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}
