package event

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	StatusReceived   = "RECEIVED"
	StatusForwarding = "FORWARDING"
	StatusForwarded  = "FORWARDED"
	StatusFailed     = "FAILED"
	StatusQueued     = "QUEUED"

	DefaultReconnectFlushLimit = 50
	MaxAutoForwardAttempts     = 2
	MaxResponseBodyStore       = 64 << 10
)

var ErrNotFound = errors.New("event not found")

type Event struct {
	ID                uuid.UUID       `json:"id"`
	EndpointID        uuid.UUID       `json:"endpoint_id"`
	Method            string          `json:"method"`
	Path              string          `json:"path"`
	Headers           json.RawMessage `json:"headers"`
	QueryParams       json.RawMessage `json:"query_params"`
	Body              json.RawMessage `json:"body,omitempty"`
	RawBody           string          `json:"raw_body"`
	ContentType       string          `json:"content_type,omitempty"`
	IPAddress         string          `json:"ip_address,omitempty"`
	ReceivedAt        time.Time       `json:"received_at"`
	ForwardingStatus  string          `json:"forwarding_status"`
	ForwardedAt       *time.Time      `json:"forwarded_at,omitempty"`
	AttemptCount      int             `json:"attempt_count"`
	LastError         *string         `json:"last_error,omitempty"`
}

type Attempt struct {
	ID              uuid.UUID       `json:"id"`
	EventID         uuid.UUID       `json:"event_id"`
	EndpointTarget  string          `json:"endpoint_target"`
	ResponseStatus  *int            `json:"response_status,omitempty"`
	ResponseHeaders json.RawMessage `json:"response_headers,omitempty"`
	ResponseBody    *string         `json:"response_body,omitempty"`
	DurationMs      int             `json:"duration_ms"`
	AttemptedAt     time.Time       `json:"attempted_at"`
	Error           *string         `json:"error,omitempty"`
}

type CreateInput struct {
	ID           uuid.UUID
	EndpointID   uuid.UUID
	Method       string
	Path         string
	Headers      map[string]string
	QueryParams  map[string]string
	RawBody      []byte
	ContentType  string
	IPAddress    string
}

type AckInput struct {
	EventID        uuid.UUID
	EndpointTarget string
	StatusCode     int
	Headers        map[string]string
	Body           string
	DurationMs     int
	Error          string
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) CreateReceived(ctx context.Context, in CreateInput) (Event, error) {
	headersJSON, err := json.Marshal(in.Headers)
	if err != nil {
		return Event{}, fmt.Errorf("failed to marshal headers: %w", err)
	}
	queryJSON, err := json.Marshal(in.QueryParams)
	if err != nil {
		return Event{}, fmt.Errorf("failed to marshal query params: %w", err)
	}
	var bodyJSON []byte
	if json.Valid(in.RawBody) {
		bodyJSON = append([]byte(nil), in.RawBody...)
	}
	id := in.ID
	if id == uuid.Nil {
		id = uuid.New()
	}
	ev := Event{
		ID:               id,
		EndpointID:       in.EndpointID,
		Method:           in.Method,
		Path:             in.Path,
		Headers:          headersJSON,
		QueryParams:      queryJSON,
		Body:             bodyJSON,
		RawBody:          string(in.RawBody),
		ContentType:      in.ContentType,
		IPAddress:        in.IPAddress,
		ForwardingStatus: StatusReceived,
	}
	err = s.pool.QueryRow(ctx, `
		INSERT INTO webhook_events (
			id, endpoint_id, method, path, headers, query_params, body, raw_body,
			content_type, ip_address, forwarding_status
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
		RETURNING received_at, attempt_count
	`, ev.ID, ev.EndpointID, ev.Method, ev.Path, ev.Headers, ev.QueryParams, nullableJSON(bodyJSON),
		ev.RawBody, nullIfEmpty(ev.ContentType), nullIfEmpty(ev.IPAddress), ev.ForwardingStatus,
	).Scan(&ev.ReceivedAt, &ev.AttemptCount)
	if err != nil {
		return Event{}, fmt.Errorf("failed to insert webhook event: %w", err)
	}
	return ev, nil
}

func (s *Store) MarkForwarding(ctx context.Context, id uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE webhook_events SET forwarding_status = $2 WHERE id = $1
	`, id, StatusForwarding)
	if err != nil {
		return fmt.Errorf("failed to mark forwarding: %w", err)
	}
	return nil
}

func (s *Store) MarkQueued(ctx context.Context, id uuid.UUID, lastError string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE webhook_events
		SET forwarding_status = $2, last_error = $3
		WHERE id = $1
	`, id, StatusQueued, nullIfEmpty(lastError))
	if err != nil {
		return fmt.Errorf("failed to mark queued: %w", err)
	}
	return nil
}

func (s *Store) MarkInspectOnly(ctx context.Context, id uuid.UUID, lastError string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE webhook_events
		SET forwarding_status = $2, last_error = $3, forwarded_at = NULL
		WHERE id = $1
	`, id, StatusReceived, nullIfEmpty(lastError))
	if err != nil {
		return fmt.Errorf("failed to mark inspect-only: %w", err)
	}
	return nil
}

func (s *Store) RecordAck(ctx context.Context, in AckInput) (Event, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Event{}, fmt.Errorf("failed to begin ack tx: %w", err)
	}
	defer tx.Rollback(ctx)

	headersJSON, err := json.Marshal(in.Headers)
	if err != nil {
		return Event{}, fmt.Errorf("failed to marshal response headers: %w", err)
	}
	body := in.Body
	if len(body) > MaxResponseBodyStore {
		body = body[:MaxResponseBodyStore]
	}
	var statusPtr *int
	if in.Error == "" {
		statusPtr = &in.StatusCode
	}
	var bodyPtr *string
	if body != "" {
		bodyPtr = &body
	}
	var errPtr *string
	if in.Error != "" {
		errPtr = &in.Error
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO event_attempts (
			event_id, endpoint_target, response_status, response_headers, response_body, duration_ms, error
		) VALUES ($1,$2,$3,$4,$5,$6,$7)
	`, in.EventID, in.EndpointTarget, statusPtr, headersJSON, bodyPtr, in.DurationMs, errPtr)
	if err != nil {
		return Event{}, fmt.Errorf("failed to insert attempt: %w", err)
	}

	var forwardedAt *time.Time
	now := time.Now().UTC()
	terminalSkip := in.Error == "local forwarding disabled" ||
		in.Error == "forward_to not set" ||
		strings.HasPrefix(in.Error, "forward_to not set")
	gotHTTPResponse := in.Error == "" && in.StatusCode > 0
	failed := in.Error != "" || in.StatusCode >= 400 || in.StatusCode == 0
	if failed {
		lastErr := in.Error
		if lastErr == "" {
			lastErr = fmt.Sprintf("upstream status %d", in.StatusCode)
		}
		status := StatusFailed
		if !terminalSkip && !gotHTTPResponse {
			status = StatusQueued
		}
		_, err = tx.Exec(ctx, `
			UPDATE webhook_events
			SET forwarding_status = CASE
			      WHEN attempt_count + 1 >= $4 THEN $5
			      ELSE $2
			    END,
			    attempt_count = attempt_count + 1,
			    last_error = $3,
			    forwarded_at = NULL
			WHERE id = $1
		`, in.EventID, status, lastErr, MaxAutoForwardAttempts, StatusFailed)
		if err != nil {
			return Event{}, fmt.Errorf("failed to mark failed: %w", err)
		}
	} else {
		forwardedAt = &now
		_, err = tx.Exec(ctx, `
			UPDATE webhook_events
			SET forwarding_status = $2,
			    attempt_count = attempt_count + 1,
			    last_error = NULL,
			    forwarded_at = $3
			WHERE id = $1
		`, in.EventID, StatusForwarded, forwardedAt)
		if err != nil {
			return Event{}, fmt.Errorf("failed to mark forwarded: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return Event{}, fmt.Errorf("failed to commit ack: %w", err)
	}
	return s.GetByID(ctx, in.EventID)
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (Event, error) {
	var ev Event
	var body []byte
	var contentType, ip *string
	var lastErr *string
	err := s.pool.QueryRow(ctx, `
		SELECT id, endpoint_id, method, path, headers, query_params, body, raw_body,
		       content_type, ip_address, received_at, forwarding_status, forwarded_at,
		       attempt_count, last_error
		FROM webhook_events WHERE id = $1
	`, id).Scan(
		&ev.ID, &ev.EndpointID, &ev.Method, &ev.Path, &ev.Headers, &ev.QueryParams, &body, &ev.RawBody,
		&contentType, &ip, &ev.ReceivedAt, &ev.ForwardingStatus, &ev.ForwardedAt,
		&ev.AttemptCount, &lastErr,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Event{}, ErrNotFound
	}
	if err != nil {
		return Event{}, fmt.Errorf("failed to get event: %w", err)
	}
	ev.Body = body
	if contentType != nil {
		ev.ContentType = *contentType
	}
	if ip != nil {
		ev.IPAddress = *ip
	}
	ev.LastError = lastErr
	return ev, nil
}

func (s *Store) ListByEndpoint(ctx context.Context, endpointID uuid.UUID, limit, offset int) ([]Event, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, endpoint_id, method, path, headers, query_params, body, raw_body,
		       content_type, ip_address, received_at, forwarding_status, forwarded_at,
		       attempt_count, last_error
		FROM webhook_events
		WHERE endpoint_id = $1
		ORDER BY received_at DESC
		LIMIT $2 OFFSET $3
	`, endpointID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

func (s *Store) ListPendingForEndpoint(ctx context.Context, endpointID uuid.UUID, limit int) ([]Event, error) {
	if limit <= 0 {
		limit = DefaultReconnectFlushLimit
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, endpoint_id, method, path, headers, query_params, body, raw_body,
		       content_type, ip_address, received_at, forwarding_status, forwarded_at,
		       attempt_count, last_error
		FROM webhook_events
		WHERE endpoint_id = $1
		  AND forwarding_status IN ($2, $3, $4)
		  AND attempt_count < $5
		ORDER BY received_at ASC
		LIMIT $6
	`, endpointID, StatusQueued, StatusFailed, StatusForwarding, MaxAutoForwardAttempts, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list pending events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

func (s *Store) ListAttempts(ctx context.Context, eventID uuid.UUID) ([]Attempt, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, event_id, endpoint_target, response_status, response_headers, response_body,
		       duration_ms, attempted_at, error
		FROM event_attempts
		WHERE event_id = $1
		ORDER BY attempted_at ASC
	`, eventID)
	if err != nil {
		return nil, fmt.Errorf("failed to list attempts: %w", err)
	}
	defer rows.Close()
	out := make([]Attempt, 0)
	for rows.Next() {
		var a Attempt
		if err := rows.Scan(
			&a.ID, &a.EventID, &a.EndpointTarget, &a.ResponseStatus, &a.ResponseHeaders, &a.ResponseBody,
			&a.DurationMs, &a.AttemptedAt, &a.Error,
		); err != nil {
			return nil, fmt.Errorf("failed to scan attempt: %w", err)
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (s *Store) DeleteOlderThan(ctx context.Context, age time.Duration) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM webhook_events WHERE received_at < NOW() - $1::interval
	`, fmt.Sprintf("%d seconds", int(age.Seconds())))
	if err != nil {
		return 0, fmt.Errorf("failed to prune events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM webhook_events WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("failed to delete event: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func scanEvents(rows pgx.Rows) ([]Event, error) {
	out := make([]Event, 0)
	for rows.Next() {
		var ev Event
		var body []byte
		var contentType, ip *string
		var lastErr *string
		if err := rows.Scan(
			&ev.ID, &ev.EndpointID, &ev.Method, &ev.Path, &ev.Headers, &ev.QueryParams, &body, &ev.RawBody,
			&contentType, &ip, &ev.ReceivedAt, &ev.ForwardingStatus, &ev.ForwardedAt,
			&ev.AttemptCount, &lastErr,
		); err != nil {
			return nil, fmt.Errorf("failed to scan event: %w", err)
		}
		ev.Body = body
		if contentType != nil {
			ev.ContentType = *contentType
		}
		if ip != nil {
			ev.IPAddress = *ip
		}
		ev.LastError = lastErr
		out = append(out, ev)
	}
	return out, rows.Err()
}

func nullableJSON(b []byte) any {
	if len(b) == 0 {
		return nil
	}
	return b
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}
