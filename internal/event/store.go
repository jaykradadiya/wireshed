package event

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	StatusReceived       = "RECEIVED"
	StatusForwarding     = "FORWARDING"
	StatusForwarded      = "FORWARDED"
	StatusFailed         = "FAILED"
	StatusQueued         = "QUEUED"
	StatusRetryScheduled = "RETRY_SCHEDULED"
	StatusDeadLettered   = "DEAD_LETTERED"

	DefaultReconnectFlushLimit = 50
	MaxAutoForwardAttempts     = 2
	MaxResponseBodyStore       = 64 << 10

	ReplayJobPending   = "PENDING"
	ReplayJobRunning   = "RUNNING"
	ReplayJobCompleted = "COMPLETED"
	ReplayJobFailed    = "FAILED"
	ReplayJobCancelled = "CANCELLED"

	MaxReplayJobEvents = 1000
)

var (
	ErrNotFound          = errors.New("event not found")
	ErrReplayCapExceeded = errors.New("replay filter matches more than the maximum allowed events")
)

type ReplayJob struct {
	ID                uuid.UUID  `json:"id"`
	EndpointID        uuid.UUID  `json:"endpoint_id"`
	RequestedByUserID *uuid.UUID `json:"requested_by_user_id,omitempty"`
	Status            string     `json:"status"`
	TotalEvents       int        `json:"total_events"`
	DispatchedCount   int        `json:"dispatched_count"`
	FailedCount       int        `json:"failed_count"`
	LastError         *string    `json:"last_error,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	StartedAt         *time.Time `json:"started_at,omitempty"`
	FinishedAt        *time.Time `json:"finished_at,omitempty"`
}

const eventColumns = `id, endpoint_id, method, path, headers, query_params, body, raw_body, raw_bytes,
	       content_type, ip_address, received_at, forwarding_status, forwarded_at,
	       attempt_count, last_error, next_attempt_at, delivery_deadline_at, dead_lettered_at`

// eventSummaryColumns projects empty body/raw_body to dramatically reduce network egress
// during event list/search queries. Full bodies are retrieved on-demand via GetByID.
const eventSummaryColumns = `id, endpoint_id, method, path, headers, query_params, ''::bytea AS body, '' AS raw_body, NULL::bytea AS raw_bytes,
	       content_type, ip_address, received_at, forwarding_status, forwarded_at,
	       attempt_count, last_error, next_attempt_at, delivery_deadline_at, dead_lettered_at`

// prefixColumns qualifies each column in a comma-separated column list with
// the given table alias, for use in queries (e.g. CTEs) where the bare
// column list would be ambiguous.
func prefixColumns(alias, columns string) string {
	parts := strings.Split(columns, ",")
	for i, p := range parts {
		parts[i] = alias + "." + strings.TrimSpace(p)
	}
	return strings.Join(parts, ", ")
}

type Event struct {
	ID          uuid.UUID       `json:"id"`
	EndpointID  uuid.UUID       `json:"endpoint_id"`
	Method      string          `json:"method"`
	Path        string          `json:"path"`
	Headers     json.RawMessage `json:"headers"`
	QueryParams json.RawMessage `json:"query_params"`
	Body        json.RawMessage `json:"body,omitempty"`
	RawBody     string          `json:"raw_body"`
	// RawBytes is the original body, set only when RawBody could not hold it exactly.
	RawBytes           []byte     `json:"raw_body_base64,omitempty"`
	ContentType        string     `json:"content_type,omitempty"`
	IPAddress          string     `json:"ip_address,omitempty"`
	ReceivedAt         time.Time  `json:"received_at"`
	ForwardingStatus   string     `json:"forwarding_status"`
	ForwardedAt        *time.Time `json:"forwarded_at,omitempty"`
	AttemptCount       int        `json:"attempt_count"`
	LastError          *string    `json:"last_error,omitempty"`
	NextAttemptAt      *time.Time `json:"next_attempt_at,omitempty"`
	DeliveryDeadlineAt *time.Time `json:"delivery_deadline_at,omitempty"`
	DeadLetteredAt     *time.Time `json:"dead_lettered_at,omitempty"`
}

type TimelineEntry struct {
	ID        uuid.UUID       `json:"id"`
	EventID   uuid.UUID       `json:"event_id"`
	Type      string          `json:"type"`
	Message   string          `json:"message,omitempty"`
	Metadata  json.RawMessage `json:"metadata"`
	CreatedAt time.Time       `json:"created_at"`
}

type SearchFilter struct {
	Status       string
	EventID      *uuid.UUID
	Method       string
	PayloadQuery string
	From         *time.Time
	To           *time.Time
	IPAddress    string
	Limit        int
	Offset       int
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
	ID          uuid.UUID
	EndpointID  uuid.UUID
	Method      string
	Path        string
	Headers     map[string]string
	QueryParams map[string]string
	RawBody     []byte
	ContentType string
	IPAddress   string
	// InspectOnlyNote, when set, records that the event is stored but not forwarded.
	InspectOnlyNote string
}

type AckInput struct {
	EventID                uuid.UUID
	EndpointTarget         string
	StatusCode             int
	Headers                map[string]string
	Body                   string
	DurationMs             int
	Error                  string
	RetryMaxAttempts       int
	RetryWindowHours       int
	RetryInitialDelaySecs  int
	RetryBackoffMultiplier float64
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

// CreateReceived stores an incoming webhook together with its first timeline
// entries in one statement, so an event is never saved without its history.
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
	text, rawBytes := splitRawBody(in.RawBody)
	ev := Event{
		ID:               id,
		EndpointID:       in.EndpointID,
		Method:           in.Method,
		Path:             in.Path,
		Headers:          headersJSON,
		QueryParams:      queryJSON,
		Body:             bodyJSON,
		RawBody:          text,
		RawBytes:         rawBytes,
		ContentType:      in.ContentType,
		IPAddress:        in.IPAddress,
		ForwardingStatus: StatusReceived,
	}
	kinds, messages := []string{"received"}, []string{"Webhook received"}
	if in.InspectOnlyNote != "" {
		kinds, messages = append(kinds, "inspect_only"), append(messages, in.InspectOnlyNote)
		ev.LastError = &in.InspectOnlyNote
	}
	err = s.insertReceived(ctx, &ev, kinds, messages)
	if ev.Body != nil && isDataException(err) {
		// Go accepts some JSON that JSONB rejects, such as "\u0000" or invalid
		// UTF-8. The parsed copy is best effort, so keep the event without it.
		ev.Body = nil
		err = s.insertReceived(ctx, &ev, kinds, messages)
	}
	if err != nil {
		return Event{}, fmt.Errorf("failed to insert webhook event: %w", err)
	}
	return ev, nil
}

func (s *Store) insertReceived(ctx context.Context, ev *Event, kinds, messages []string) error {
	return s.pool.QueryRow(ctx, `
		WITH ev AS (
			INSERT INTO webhook_events (
				id, endpoint_id, method, path, headers, query_params, body, raw_body, raw_bytes,
				content_type, ip_address, forwarding_status, last_error
			) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
			RETURNING id, received_at, attempt_count
		), timeline AS (
			INSERT INTO event_delivery_timeline (event_id, type, message, metadata, created_at)
			SELECT ev.id, t.kind, t.message, 'null'::jsonb, ev.received_at + (t.n - 1) * INTERVAL '1 microsecond'
			FROM ev, unnest($14::text[], $15::text[]) WITH ORDINALITY AS t(kind, message, n)
		)
		SELECT received_at, attempt_count FROM ev
	`, ev.ID, ev.EndpointID, ev.Method, ev.Path, ev.Headers, ev.QueryParams, nullableJSON(ev.Body),
		ev.RawBody, ev.RawBytes, nullIfEmpty(ev.ContentType), nullIfEmpty(ev.IPAddress), ev.ForwardingStatus,
		ev.LastError, kinds, messages,
	).Scan(&ev.ReceivedAt, &ev.AttemptCount)
}

// splitRawBody returns the body as text PostgreSQL can store. When that text
// differs from the original, it also returns the original bytes.
func splitRawBody(raw []byte) (string, []byte) {
	text := strings.ToValidUTF8(strings.ReplaceAll(string(raw), "\x00", "\ufffd"), "\ufffd")
	if text == string(raw) {
		return text, nil
	}
	return text, append([]byte(nil), raw...)
}

// isDataException reports SQLSTATE class 22, PostgreSQL's invalid-value errors.
func isDataException(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && strings.HasPrefix(pgErr.Code, "22")
}

func (s *Store) MarkForwarding(ctx context.Context, id uuid.UUID) error {
	return s.markWithTimeline(ctx, id, "dispatched", "Sent to local receiver",
		`forwarding_status = $4, next_attempt_at = NULL`, StatusForwarding)
}

func (s *Store) MarkQueued(ctx context.Context, id uuid.UUID, lastError string) error {
	return s.markWithTimeline(ctx, id, "queued", lastError,
		`forwarding_status = $4, last_error = $5, next_attempt_at = NOW()`, StatusQueued, nullIfEmpty(lastError))
}

func (s *Store) MarkInspectOnly(ctx context.Context, id uuid.UUID, lastError string) error {
	return s.markWithTimeline(ctx, id, "inspect_only", lastError,
		`forwarding_status = $4, last_error = $5, forwarded_at = NULL, next_attempt_at = NULL`, StatusReceived, nullIfEmpty(lastError))
}

// markWithTimeline updates an event and records why in one statement. set is a
// trusted SQL fragment whose arguments start at $4.
func (s *Store) markWithTimeline(ctx context.Context, id uuid.UUID, kind, message, set string, args ...any) error {
	tag, err := s.pool.Exec(ctx, `
		WITH ev AS (
			UPDATE webhook_events SET `+set+` WHERE id = $1 RETURNING id
		)
		INSERT INTO event_delivery_timeline (event_id, type, message, metadata)
		SELECT id, $2, $3, 'null'::jsonb FROM ev
	`, append([]any{id, kind, nullIfEmpty(message)}, args...)...)
	if err != nil {
		return fmt.Errorf("failed to mark event %s: %w", kind, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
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
	failed := in.Error != "" || in.StatusCode >= 400 || in.StatusCode == 0
	outcomeStatus := StatusForwarded
	ackMetadata := map[string]any{"status_code": in.StatusCode, "duration_ms": in.DurationMs}
	if failed {
		lastErr := in.Error
		if lastErr == "" {
			lastErr = fmt.Sprintf("upstream status %d", in.StatusCode)
		}
		maxAttempts := in.RetryMaxAttempts
		if maxAttempts < 1 {
			maxAttempts = MaxAutoForwardAttempts
		}
		windowHours := in.RetryWindowHours
		if windowHours < 1 {
			windowHours = 24
		}
		delaySeconds := in.RetryInitialDelaySecs
		if delaySeconds < 1 {
			delaySeconds = 60
		}
		retryable := in.Error != "" || in.StatusCode == 429 || in.StatusCode >= 500
		status := StatusDeadLettered
		var nextAttempt any
		var deadLetteredAt any
		if terminalSkip {
			status = StatusFailed
		} else if retryable {
			attemptNumber := 1
			var currentAttempts int
			if err := tx.QueryRow(ctx, `SELECT attempt_count FROM webhook_events WHERE id = $1 FOR UPDATE`, in.EventID).Scan(&currentAttempts); err != nil {
				return Event{}, err
			}
			attemptNumber = currentAttempts + 1
			delay := time.Duration(delaySeconds) * time.Second
			if attemptNumber > 1 && in.RetryBackoffMultiplier > 1 {
				multiplier := math.Pow(in.RetryBackoffMultiplier, float64(attemptNumber-1))
				if multiplier > 86400 {
					multiplier = 86400
				}
				delay = time.Duration(float64(delay) * multiplier)
			}
			if delay > 24*time.Hour || delay <= 0 {
				delay = 24 * time.Hour
			}
			if attemptNumber < maxAttempts {
				status = StatusRetryScheduled
				nextAttempt = time.Now().UTC().Add(delay)
			} else {
				deadLetteredAt = time.Now().UTC()
			}
		} else {
			deadLetteredAt = time.Now().UTC()
		}
		_, err = tx.Exec(ctx, `
			UPDATE webhook_events
			SET forwarding_status = $2,
			    attempt_count = attempt_count + 1,
			    last_error = $3,
			    forwarded_at = NULL,
			    next_attempt_at = $4,
			    delivery_deadline_at = COALESCE(delivery_deadline_at, NOW() + make_interval(hours => $5)),
			    dead_lettered_at = $6
			WHERE id = $1
		`, in.EventID, status, lastErr, nextAttempt, windowHours, deadLetteredAt)
		if err != nil {
			return Event{}, fmt.Errorf("failed to mark failed: %w", err)
		}
		outcomeStatus = status
	} else {
		forwardedAt = &now
		_, err = tx.Exec(ctx, `
			UPDATE webhook_events
			SET forwarding_status = $2,
			    attempt_count = attempt_count + 1,
			    last_error = NULL,
			    forwarded_at = $3,
			    next_attempt_at = NULL
			WHERE id = $1
		`, in.EventID, StatusForwarded, forwardedAt)
		if err != nil {
			return Event{}, fmt.Errorf("failed to mark forwarded: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return Event{}, fmt.Errorf("failed to commit ack: %w", err)
	}
	if failed {
		message := "Delivery failed"
		if outcomeStatus == StatusRetryScheduled {
			message = "Retry scheduled"
		}
		if outcomeStatus == StatusDeadLettered {
			message = "Delivery moved to dead letter"
		}
		_ = s.appendTimeline(ctx, in.EventID, strings.ToLower(outcomeStatus), message, ackMetadata)
	} else {
		_ = s.appendTimeline(ctx, in.EventID, "response", "Local receiver responded", ackMetadata)
	}
	return s.GetByID(ctx, in.EventID)
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (Event, error) {
	var ev Event
	var body []byte
	var contentType, ip *string
	var lastErr *string
	err := s.pool.QueryRow(ctx, `
		SELECT id, endpoint_id, method, path, headers, query_params, body, raw_body, raw_bytes,
		       content_type, ip_address, received_at, forwarding_status, forwarded_at,
		       attempt_count, last_error, next_attempt_at, delivery_deadline_at, dead_lettered_at
		FROM webhook_events WHERE id = $1
	`, id).Scan(
		&ev.ID, &ev.EndpointID, &ev.Method, &ev.Path, &ev.Headers, &ev.QueryParams, &body, &ev.RawBody, &ev.RawBytes,
		&contentType, &ip, &ev.ReceivedAt, &ev.ForwardingStatus, &ev.ForwardedAt,
		&ev.AttemptCount, &lastErr, &ev.NextAttemptAt, &ev.DeliveryDeadlineAt, &ev.DeadLetteredAt,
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
		SELECT `+eventSummaryColumns+`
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
		SELECT `+eventColumns+`
		FROM webhook_events
		WHERE endpoint_id = $1
		  AND forwarding_status IN ($2, $3)
		  AND (next_attempt_at IS NULL OR next_attempt_at <= NOW())
		ORDER BY received_at ASC
		LIMIT $4
	`, endpointID, StatusQueued, StatusRetryScheduled, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list pending events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

// ListDue returns events ready for (re)dispatch. For endpoints with
// strict_ordering enabled, at most one due event is returned per endpoint,
// and none while an older event for that endpoint is still FORWARDING.
func (s *Store) ListDue(ctx context.Context, limit int) ([]Event, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	rows, err := s.pool.Query(ctx, `
		WITH candidates AS (
			SELECT e.*, ep.strict_ordering,
			       ROW_NUMBER() OVER (PARTITION BY e.endpoint_id ORDER BY e.received_at ASC) AS rn
			FROM webhook_events e
			JOIN webhook_endpoints ep ON ep.id = e.endpoint_id
			WHERE e.forwarding_status IN ($1, $2)
			  AND (e.next_attempt_at IS NULL OR e.next_attempt_at <= NOW())
			  AND (e.delivery_deadline_at IS NULL OR e.delivery_deadline_at > NOW())
		)
		SELECT `+prefixColumns("c", eventColumns)+`
		FROM candidates c
		WHERE (NOT c.strict_ordering OR c.rn = 1)
		  AND (NOT c.strict_ordering OR NOT EXISTS (
		        SELECT 1 FROM webhook_events f
		        WHERE f.endpoint_id = c.endpoint_id
		          AND f.forwarding_status = $3
		          AND f.received_at < c.received_at
		      ))
		ORDER BY c.received_at ASC LIMIT $4
	`, StatusQueued, StatusRetryScheduled, StatusForwarding, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list due events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

// HasOlderInFlight reports whether a strictly-ordered endpoint has any
// non-terminal event received before the given time, so a fresh webhook can
// be queued behind it instead of jumping the line.
func (s *Store) HasOlderInFlight(ctx context.Context, endpointID uuid.UUID, before time.Time) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM webhook_events
			WHERE endpoint_id = $1
			  AND received_at < $2
			  AND forwarding_status IN ($3, $4, $5)
		)
	`, endpointID, before, StatusQueued, StatusRetryScheduled, StatusForwarding).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("failed to check for older in-flight events: %w", err)
	}
	return exists, nil
}

// ReclaimStaleForwarding flips events stuck in FORWARDING for longer than
// olderThan back to QUEUED, so a dead browser tab can't wedge a strictly
// ordered endpoint (or simply stall non-ordered deliveries) forever.
func (s *Store) ReclaimStaleForwarding(ctx context.Context, olderThan time.Duration) ([]uuid.UUID, error) {
	rows, err := s.pool.Query(ctx, `
		UPDATE webhook_events
		SET forwarding_status = $1
		WHERE forwarding_status = $2
		  AND COALESCE((SELECT MAX(created_at) FROM event_delivery_timeline t WHERE t.event_id = webhook_events.id AND t.type = 'dispatched'), received_at) < NOW() - $3::interval
		RETURNING id
	`, StatusQueued, StatusForwarding, fmt.Sprintf("%d seconds", int(olderThan.Seconds())))
	if err != nil {
		return nil, fmt.Errorf("failed to reclaim stale forwarding events: %w", err)
	}
	defer rows.Close()
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for _, id := range ids {
		_ = s.appendTimeline(ctx, id, "reclaimed", "Stale forwarding attempt reclaimed for redelivery", nil)
	}
	return ids, nil
}

func (s *Store) DeadLetterExpired(ctx context.Context) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		UPDATE webhook_events
		SET forwarding_status = $1, dead_lettered_at = NOW(), next_attempt_at = NULL,
		    last_error = COALESCE(last_error, 'delivery retry window expired')
		WHERE forwarding_status IN ($2, $3)
		  AND delivery_deadline_at IS NOT NULL AND delivery_deadline_at <= NOW()
	`, StatusDeadLettered, StatusQueued, StatusRetryScheduled)
	if err != nil {
		return 0, fmt.Errorf("failed to dead-letter expired events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) ListDeadLettered(ctx context.Context, endpointID uuid.UUID, limit, offset int) ([]Event, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT `+eventColumns+`
		FROM webhook_events
		WHERE endpoint_id = $1 AND forwarding_status = $2
		ORDER BY dead_lettered_at DESC NULLS LAST, received_at DESC
		LIMIT $3 OFFSET $4
	`, endpointID, StatusDeadLettered, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to list dead-lettered events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

func (s *Store) CountDeadLettered(ctx context.Context, endpointID uuid.UUID) (int, error) {
	var count int
	err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM webhook_events WHERE endpoint_id = $1 AND forwarding_status = $2
	`, endpointID, StatusDeadLettered).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("failed to count dead-lettered events: %w", err)
	}
	return count, nil
}

// DiscardDeadLettered transitions dead-lettered events to the terminal FAILED
// state (never hard-deletes, preserving the forensic payload) and appends a
// timeline entry for each. When ids is empty, all dead-lettered events for
// the endpoint are discarded.
func (s *Store) DiscardDeadLettered(ctx context.Context, endpointID uuid.UUID, ids []uuid.UUID) (int64, error) {
	var rows pgx.Rows
	var err error
	if len(ids) == 0 {
		rows, err = s.pool.Query(ctx, `
			UPDATE webhook_events SET forwarding_status = $1
			WHERE endpoint_id = $2 AND forwarding_status = $3
			RETURNING id
		`, StatusFailed, endpointID, StatusDeadLettered)
	} else {
		rows, err = s.pool.Query(ctx, `
			UPDATE webhook_events SET forwarding_status = $1
			WHERE endpoint_id = $2 AND forwarding_status = $3 AND id = ANY($4)
			RETURNING id
		`, StatusFailed, endpointID, StatusDeadLettered, ids)
	}
	if err != nil {
		return 0, fmt.Errorf("failed to discard dead-lettered events: %w", err)
	}
	defer rows.Close()
	var affected []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return 0, err
		}
		affected = append(affected, id)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	for _, id := range affected {
		_ = s.appendTimeline(ctx, id, "discarded", "Dead-lettered event discarded", nil)
	}
	return int64(len(affected)), nil
}

// RequeueDeadLettered resets dead-lettered events back to QUEUED with a fresh
// attempt count and delivery deadline. When ids is empty, all dead-lettered
// events for the endpoint are requeued.
func (s *Store) RequeueDeadLettered(ctx context.Context, endpointID uuid.UUID, ids []uuid.UUID, windowHours int) (int64, error) {
	if windowHours <= 0 {
		windowHours = 24
	}
	var rows pgx.Rows
	var err error
	if len(ids) == 0 {
		rows, err = s.pool.Query(ctx, `
			UPDATE webhook_events
			SET forwarding_status = $1, attempt_count = 0, next_attempt_at = NULL,
			    dead_lettered_at = NULL, delivery_deadline_at = NOW() + make_interval(hours => $4)
			WHERE endpoint_id = $2 AND forwarding_status = $3
			RETURNING id
		`, StatusQueued, endpointID, StatusDeadLettered, windowHours)
	} else {
		rows, err = s.pool.Query(ctx, `
			UPDATE webhook_events
			SET forwarding_status = $1, attempt_count = 0, next_attempt_at = NULL,
			    dead_lettered_at = NULL, delivery_deadline_at = NOW() + make_interval(hours => $5)
			WHERE endpoint_id = $2 AND forwarding_status = $3 AND id = ANY($4)
			RETURNING id
		`, StatusQueued, endpointID, StatusDeadLettered, ids, windowHours)
	}
	if err != nil {
		return 0, fmt.Errorf("failed to requeue dead-lettered events: %w", err)
	}
	defer rows.Close()
	var affected []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return 0, err
		}
		affected = append(affected, id)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	for _, id := range affected {
		_ = s.appendTimeline(ctx, id, "replay_requested", "Dead-lettered event requeued for redelivery", nil)
	}
	return int64(len(affected)), nil
}

// CreateReplayJob matches a filter against an endpoint's events (capped at
// MaxReplayJobEvents) and persists a job plus the matched event ids as a
// resumable work list. Rejects rather than silently truncating when the
// filter matches too many events.
func (s *Store) CreateReplayJob(ctx context.Context, endpointID uuid.UUID, requestedBy *uuid.UUID, filter SearchFilter) (ReplayJob, error) {
	where, args := searchWhere(endpointID, filter)
	args = append(args, MaxReplayJobEvents+1)
	countQuery := fmt.Sprintf(`SELECT id FROM webhook_events WHERE %s LIMIT $%d`, where, len(args))
	rows, err := s.pool.Query(ctx, countQuery, args...)
	if err != nil {
		return ReplayJob{}, fmt.Errorf("failed to match replay filter: %w", err)
	}
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return ReplayJob{}, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return ReplayJob{}, err
	}
	if len(ids) > MaxReplayJobEvents {
		return ReplayJob{}, ErrReplayCapExceeded
	}

	filterJSON, err := json.Marshal(filter)
	if err != nil {
		return ReplayJob{}, fmt.Errorf("failed to marshal replay filter: %w", err)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ReplayJob{}, err
	}
	defer tx.Rollback(ctx)

	var job ReplayJob
	err = tx.QueryRow(ctx, `
		INSERT INTO replay_jobs (endpoint_id, requested_by_user_id, filter, total_events)
		VALUES ($1, $2, $3, $4)
		RETURNING id, endpoint_id, requested_by_user_id, status, total_events, dispatched_count, failed_count, last_error, created_at, started_at, finished_at
	`, endpointID, requestedBy, filterJSON, len(ids)).Scan(
		&job.ID, &job.EndpointID, &job.RequestedByUserID, &job.Status, &job.TotalEvents,
		&job.DispatchedCount, &job.FailedCount, &job.LastError, &job.CreatedAt, &job.StartedAt, &job.FinishedAt,
	)
	if err != nil {
		return ReplayJob{}, fmt.Errorf("failed to create replay job: %w", err)
	}
	for _, id := range ids {
		if _, err := tx.Exec(ctx, `INSERT INTO replay_job_events (job_id, event_id) VALUES ($1, $2)`, job.ID, id); err != nil {
			return ReplayJob{}, fmt.Errorf("failed to enqueue replay job event: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return ReplayJob{}, err
	}
	return job, nil
}

func (s *Store) GetReplayJob(ctx context.Context, id uuid.UUID) (ReplayJob, error) {
	var job ReplayJob
	err := s.pool.QueryRow(ctx, `
		SELECT id, endpoint_id, requested_by_user_id, status, total_events, dispatched_count, failed_count, last_error, created_at, started_at, finished_at
		FROM replay_jobs WHERE id = $1
	`, id).Scan(
		&job.ID, &job.EndpointID, &job.RequestedByUserID, &job.Status, &job.TotalEvents,
		&job.DispatchedCount, &job.FailedCount, &job.LastError, &job.CreatedAt, &job.StartedAt, &job.FinishedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return ReplayJob{}, ErrNotFound
	}
	if err != nil {
		return ReplayJob{}, fmt.Errorf("failed to get replay job: %w", err)
	}
	return job, nil
}

func (s *Store) ListReplayJobsForEndpoint(ctx context.Context, endpointID uuid.UUID, limit int) ([]ReplayJob, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, endpoint_id, requested_by_user_id, status, total_events, dispatched_count, failed_count, last_error, created_at, started_at, finished_at
		FROM replay_jobs WHERE endpoint_id = $1 ORDER BY created_at DESC LIMIT $2
	`, endpointID, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list replay jobs: %w", err)
	}
	defer rows.Close()
	out := []ReplayJob{}
	for rows.Next() {
		var job ReplayJob
		if err := rows.Scan(
			&job.ID, &job.EndpointID, &job.RequestedByUserID, &job.Status, &job.TotalEvents,
			&job.DispatchedCount, &job.FailedCount, &job.LastError, &job.CreatedAt, &job.StartedAt, &job.FinishedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, job)
	}
	return out, rows.Err()
}

// ClaimReplayJob atomically claims the oldest pending/running job using
// SKIP LOCKED so multiple scheduler ticks never double-process one job.
func (s *Store) ClaimReplayJob(ctx context.Context) (ReplayJob, bool, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ReplayJob{}, false, err
	}
	defer tx.Rollback(ctx)
	var job ReplayJob
	err = tx.QueryRow(ctx, `
		SELECT id, endpoint_id, requested_by_user_id, status, total_events, dispatched_count, failed_count, last_error, created_at, started_at, finished_at
		FROM replay_jobs
		WHERE status IN ($1, $2)
		ORDER BY started_at ASC NULLS FIRST, created_at ASC
		LIMIT 1
		FOR UPDATE SKIP LOCKED
	`, ReplayJobPending, ReplayJobRunning).Scan(
		&job.ID, &job.EndpointID, &job.RequestedByUserID, &job.Status, &job.TotalEvents,
		&job.DispatchedCount, &job.FailedCount, &job.LastError, &job.CreatedAt, &job.StartedAt, &job.FinishedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return ReplayJob{}, false, nil
	}
	if err != nil {
		return ReplayJob{}, false, fmt.Errorf("failed to claim replay job: %w", err)
	}
	if _, err := tx.Exec(ctx, `UPDATE replay_jobs SET status = $1, started_at = NOW() WHERE id = $2`, ReplayJobRunning, job.ID); err != nil {
		return ReplayJob{}, false, err
	}
	job.Status = ReplayJobRunning
	if err := tx.Commit(ctx); err != nil {
		return ReplayJob{}, false, err
	}
	return job, true, nil
}

// NextReplayJobEvents returns up to limit not-yet-dispatched events for a job.
func (s *Store) NextReplayJobEvents(ctx context.Context, jobID uuid.UUID, limit int) ([]Event, error) {
	if limit <= 0 {
		limit = 25
	}
	rows, err := s.pool.Query(ctx, `
		SELECT `+prefixColumns("e", eventColumns)+`
		FROM replay_job_events rje
		JOIN webhook_events e ON e.id = rje.event_id
		WHERE rje.job_id = $1 AND rje.dispatched_at IS NULL
		ORDER BY e.received_at ASC
		LIMIT $2
	`, jobID, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list next replay job events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
}

func (s *Store) MarkReplayEventDispatched(ctx context.Context, jobID, eventID uuid.UUID, dispatchErr string) error {
	if _, err := s.pool.Exec(ctx, `
		UPDATE replay_job_events SET dispatched_at = NOW() WHERE job_id = $1 AND event_id = $2
	`, jobID, eventID); err != nil {
		return fmt.Errorf("failed to mark replay job event dispatched: %w", err)
	}
	if dispatchErr != "" {
		if _, err := s.pool.Exec(ctx, `
			UPDATE replay_jobs SET dispatched_count = dispatched_count + 1, failed_count = failed_count + 1, last_error = $2
			WHERE id = $1
		`, jobID, dispatchErr); err != nil {
			return fmt.Errorf("failed to update replay job failure count: %w", err)
		}
		return nil
	}
	if _, err := s.pool.Exec(ctx, `
		UPDATE replay_jobs SET dispatched_count = dispatched_count + 1 WHERE id = $1
	`, jobID); err != nil {
		return fmt.Errorf("failed to update replay job dispatched count: %w", err)
	}
	return nil
}

func (s *Store) FinishReplayJob(ctx context.Context, jobID uuid.UUID, status string) error {
	_, err := s.pool.Exec(ctx, `
		UPDATE replay_jobs SET status = $2, finished_at = NOW() WHERE id = $1
	`, jobID, status)
	if err != nil {
		return fmt.Errorf("failed to finish replay job: %w", err)
	}
	return nil
}

// CountPendingReplayJobEvents reports how many events in a job are still
// awaiting dispatch, used to decide when a job is complete.
func (s *Store) CountPendingReplayJobEvents(ctx context.Context, jobID uuid.UUID) (int, error) {
	var count int
	err := s.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM replay_job_events WHERE job_id = $1 AND dispatched_at IS NULL
	`, jobID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("failed to count pending replay job events: %w", err)
	}
	return count, nil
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

func (s *Store) ListTimeline(ctx context.Context, eventID uuid.UUID) ([]TimelineEntry, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, event_id, type, message, metadata, created_at
		FROM event_delivery_timeline WHERE event_id = $1 ORDER BY created_at ASC
	`, eventID)
	if err != nil {
		return nil, fmt.Errorf("failed to list event timeline: %w", err)
	}
	defer rows.Close()
	out := make([]TimelineEntry, 0)
	for rows.Next() {
		var item TimelineEntry
		if err := rows.Scan(&item.ID, &item.EventID, &item.Type, &item.Message, &item.Metadata, &item.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (s *Store) AddTimeline(ctx context.Context, eventID uuid.UUID, kind, message string, metadata any) error {
	return s.appendTimeline(ctx, eventID, kind, message, metadata)
}

func (s *Store) appendTimeline(ctx context.Context, eventID uuid.UUID, kind, message string, metadata any) error {
	raw, err := json.Marshal(metadata)
	if err != nil {
		return err
	}
	_, err = s.pool.Exec(ctx, `INSERT INTO event_delivery_timeline (event_id, type, message, metadata) VALUES ($1, $2, $3, $4)`, eventID, kind, nullIfEmpty(message), raw)
	return err
}

// SearchByEndpoint is deliberately endpoint-scoped so public/capability access
// cannot be used to enumerate another endpoint's deliveries.
// searchWhere builds the WHERE clause and args for a SearchFilter scoped to
// an endpoint, shared by SearchByEndpoint and replay job matching.
func searchWhere(endpointID uuid.UUID, filter SearchFilter) (string, []any) {
	where := []string{"endpoint_id = $1"}
	args := []any{endpointID}
	add := func(sql string, value any) {
		args = append(args, value)
		where = append(where, fmt.Sprintf(sql, len(args)))
	}
	if filter.Status != "" {
		add("forwarding_status = $%d", filter.Status)
	}
	if filter.EventID != nil {
		add("id = $%d", *filter.EventID)
	}
	if filter.Method != "" {
		add("method = $%d", strings.ToUpper(filter.Method))
	}
	if filter.PayloadQuery != "" {
		add("to_tsvector('simple', LEFT(raw_body, 250000)) @@ websearch_to_tsquery('simple', $%d)", filter.PayloadQuery)
	}
	if filter.From != nil {
		add("received_at >= $%d", *filter.From)
	}
	if filter.To != nil {
		add("received_at <= $%d", *filter.To)
	}
	if filter.IPAddress != "" {
		add("ip_address = $%d", filter.IPAddress)
	}
	return strings.Join(where, " AND "), args
}

func (s *Store) SearchByEndpoint(ctx context.Context, endpointID uuid.UUID, filter SearchFilter) ([]Event, error) {
	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	where, args := searchWhere(endpointID, filter)
	args = append(args, limit, max(filter.Offset, 0))
	query := `SELECT ` + eventSummaryColumns + `
		FROM webhook_events WHERE ` + where + fmt.Sprintf(" ORDER BY received_at DESC LIMIT $%d OFFSET $%d", len(args)-1, len(args))
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to search events: %w", err)
	}
	defer rows.Close()
	return scanEvents(rows)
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

// DeleteExpiredByEffectiveRetention deletes events older than the effective
// retention window for their endpoint, applying precedence endpoint ->
// workspace -> globalHours, each clamped to maxHours.
func (s *Store) DeleteExpiredByEffectiveRetention(ctx context.Context, globalHours, maxHours int) (int64, error) {
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM webhook_events e
		USING webhook_endpoints ep
		LEFT JOIN workspaces w ON w.id = ep.workspace_id
		WHERE e.endpoint_id = ep.id
		  AND e.received_at < NOW() - make_interval(hours =>
		      LEAST(COALESCE(ep.retention_hours, w.retention_hours, $1::int), $2::int)
		  )
	`, globalHours, maxHours)
	if err != nil {
		return 0, fmt.Errorf("failed to prune events by effective retention: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) EmergencyDeleteOldest(ctx context.Context, batchSize int) (int64, error) {
	if batchSize <= 0 {
		batchSize = 1000
	}
	tag, err := s.pool.Exec(ctx, `
		DELETE FROM webhook_events
		WHERE id IN (
			SELECT id FROM webhook_events
			ORDER BY received_at ASC
			LIMIT $1
		)
	`, batchSize)
	if err != nil {
		return 0, fmt.Errorf("failed to emergency delete oldest events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) PruneOldestBounded(ctx context.Context, endpointID uuid.UUID, limit, batchCap int) (int64, error) {
	if limit <= 0 {
		return 0, nil
	}
	offset := limit
	if batchCap <= 0 {
		batchCap = 25
	}
	tag, err := s.pool.Exec(ctx, `
		WITH to_delete AS (
			SELECT e.id
			FROM webhook_events e
			WHERE e.endpoint_id = $1
			  AND e.forwarding_status NOT IN ('FORWARDING', 'QUEUED')
			  AND NOT EXISTS (
				  SELECT 1 FROM replay_job_events rje
				  JOIN replay_jobs rj ON rj.id = rje.job_id
				  WHERE rje.event_id = e.id AND rj.status IN ('PENDING', 'RUNNING')
			  )
			ORDER BY e.received_at DESC
			OFFSET $2
			LIMIT $3
		)
		DELETE FROM webhook_events WHERE id IN (SELECT id FROM to_delete)
	`, endpointID, offset, batchCap)
	if err != nil {
		return 0, fmt.Errorf("failed to prune oldest events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) PruneEndpointToLimit(ctx context.Context, endpointID uuid.UUID, limit int) (int64, error) {
	if limit <= 0 {
		return 0, nil
	}
	offset := limit
	tag, err := s.pool.Exec(ctx, `
		WITH to_delete AS (
			SELECT e.id
			FROM webhook_events e
			WHERE e.endpoint_id = $1
			  AND e.forwarding_status NOT IN ('FORWARDING', 'QUEUED')
			  AND NOT EXISTS (
				  SELECT 1 FROM replay_job_events rje
				  JOIN replay_jobs rj ON rj.id = rje.job_id
				  WHERE rje.event_id = e.id AND rj.status IN ('PENDING', 'RUNNING')
			  )
			ORDER BY e.received_at DESC
			OFFSET $2
		)
		DELETE FROM webhook_events WHERE id IN (SELECT id FROM to_delete)
	`, endpointID, offset)
	if err != nil {
		return 0, fmt.Errorf("failed to prune endpoint events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (s *Store) DeleteExcessEventsByEndpoint(ctx context.Context, defaultLimit int) (int64, error) {
	if defaultLimit <= 0 {
		defaultLimit = 100
	}
	tag, err := s.pool.Exec(ctx, `
		WITH ranked AS (
			SELECT e.id,
			       ROW_NUMBER() OVER (
			           PARTITION BY e.endpoint_id
			           ORDER BY e.received_at DESC
			       ) as rn,
			       COALESCE(ep.max_stored_events, $1) as effective_cap
			FROM webhook_events e
			JOIN webhook_endpoints ep ON ep.id = e.endpoint_id
			WHERE e.forwarding_status NOT IN ('FORWARDING', 'QUEUED')
			  AND NOT EXISTS (
				  SELECT 1 FROM replay_job_events rje
				  JOIN replay_jobs rj ON rj.id = rje.job_id
				  WHERE rje.event_id = e.id AND rj.status IN ('PENDING', 'RUNNING')
			  )
		),
		to_delete AS (
			SELECT id FROM ranked WHERE rn > effective_cap
		)
		DELETE FROM webhook_events WHERE id IN (SELECT id FROM to_delete)
	`, defaultLimit)
	if err != nil {
		return 0, fmt.Errorf("failed to delete excess events by endpoint: %w", err)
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
			&ev.ID, &ev.EndpointID, &ev.Method, &ev.Path, &ev.Headers, &ev.QueryParams, &body, &ev.RawBody, &ev.RawBytes,
			&contentType, &ip, &ev.ReceivedAt, &ev.ForwardingStatus, &ev.ForwardedAt,
			&ev.AttemptCount, &lastErr, &ev.NextAttemptAt, &ev.DeliveryDeadlineAt, &ev.DeadLetteredAt,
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

type EndpointStats struct {
	TotalEvents   int64   `json:"total_events"`
	TotalAttempts int64   `json:"total_attempts"`
	Forwarded     int64   `json:"forwarded"`
	Failed        int64   `json:"failed"`
	Retriggered   int64   `json:"retriggered"`
	SuccessRate   float64 `json:"success_rate"`
}

// GetEndpointStats computes event volume, forwarding success, failure, attempts, and retrigger totals.
func (s *Store) GetEndpointStats(ctx context.Context, endpointIDs ...uuid.UUID) (map[uuid.UUID]EndpointStats, error) {
	query := `
		SELECT 
			we.endpoint_id,
			COUNT(DISTINCT we.id) AS total_events,
			COUNT(DISTINCT we.id) FILTER (WHERE we.forwarding_status = 'FORWARDED') AS forwarded,
			COUNT(DISTINCT we.id) FILTER (WHERE we.forwarding_status IN ('FAILED', 'DEAD_LETTERED')) AS failed,
			COUNT(ea.id) AS total_attempts,
			COALESCE(COUNT(ea.id) - COUNT(DISTINCT ea.event_id), 0) AS retriggered
		FROM webhook_events we
		LEFT JOIN event_attempts ea ON ea.event_id = we.id
	`
	var rows pgx.Rows
	var err error
	if len(endpointIDs) > 0 {
		query += " WHERE we.endpoint_id = ANY($1) GROUP BY we.endpoint_id"
		rows, err = s.pool.Query(ctx, query, endpointIDs)
	} else {
		query += " GROUP BY we.endpoint_id"
		rows, err = s.pool.Query(ctx, query)
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get endpoint stats: %w", err)
	}
	defer rows.Close()

	result := make(map[uuid.UUID]EndpointStats)
	for rows.Next() {
		var epID uuid.UUID
		var st EndpointStats
		if err := rows.Scan(
			&epID,
			&st.TotalEvents,
			&st.Forwarded,
			&st.Failed,
			&st.TotalAttempts,
			&st.Retriggered,
		); err != nil {
			return nil, fmt.Errorf("failed to scan endpoint stats: %w", err)
		}
		if st.Retriggered < 0 {
			st.Retriggered = 0
		}
		attempted := st.Forwarded + st.Failed
		if attempted > 0 {
			st.SuccessRate = math.Round((float64(st.Forwarded)/float64(attempted))*1000) / 10
		} else {
			st.SuccessRate = 100.0
		}
		result[epID] = st
	}
	return result, rows.Err()
}
