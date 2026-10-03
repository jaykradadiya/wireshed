package feedback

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
	CategoryBug            = "bug"
	CategoryFeatureRequest = "feature_request"
	CategoryImprovement    = "improvement"
	CategoryGeneral        = "general"

	SeverityLow      = "low"
	SeverityMedium   = "medium"
	SeverityHigh     = "high"
	SeverityCritical = "critical"

	StatusOpen        = "open"
	StatusUnderReview = "under_review"
	StatusPlanned     = "planned"
	StatusInProgress  = "in_progress"
	StatusResolved    = "resolved"
	StatusClosed      = "closed"
)

var (
	ErrNotFound      = errors.New("feedback not found")
	ErrInvalidInput  = errors.New("invalid feedback input")
)

type FeedbackItem struct {
	ID           uuid.UUID      `json:"id"`
	Category     string         `json:"category"`
	Title        string         `json:"title"`
	Description  string         `json:"description"`
	Severity     string         `json:"severity"`
	Status       string         `json:"status"`
	UserID       *uuid.UUID     `json:"user_id,omitempty"`
	UserEmail    *string        `json:"user_email,omitempty"`
	ContactEmail string         `json:"contact_email,omitempty"`
	DeviceID     string         `json:"device_id,omitempty"`
	Metadata     map[string]any `json:"metadata"`
	AdminNotes   string         `json:"admin_notes"`
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
}

type CreateInput struct {
	Category     string         `json:"category"`
	Title        string         `json:"title"`
	Description  string         `json:"description"`
	Severity     string         `json:"severity"`
	UserID       *uuid.UUID     `json:"user_id,omitempty"`
	ContactEmail string         `json:"contact_email,omitempty"`
	DeviceID     string         `json:"device_id,omitempty"`
	Metadata     map[string]any `json:"metadata,omitempty"`
}

type UpdateInput struct {
	Status     *string `json:"status,omitempty"`
	Severity   *string `json:"severity,omitempty"`
	AdminNotes *string `json:"admin_notes,omitempty"`
}

type ListFilter struct {
	Category string `json:"category,omitempty"`
	Status   string `json:"status,omitempty"`
	Search   string `json:"search,omitempty"`
	Limit    int    `json:"limit,omitempty"`
	Offset   int    `json:"offset,omitempty"`
}

type Stats struct {
	Total           int `json:"total"`
	Open            int `json:"open"`
	Bugs            int `json:"bugs"`
	FeatureRequests int `json:"feature_requests"`
	Improvements    int `json:"improvements"`
	General         int `json:"general"`
	Resolved        int `json:"resolved"`
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) Create(ctx context.Context, in CreateInput) (FeedbackItem, error) {
	if strings.TrimSpace(in.Title) == "" {
		return FeedbackItem{}, fmt.Errorf("%w: title is required", ErrInvalidInput)
	}
	if strings.TrimSpace(in.Description) == "" {
		return FeedbackItem{}, fmt.Errorf("%w: description is required", ErrInvalidInput)
	}
	if in.Category == "" {
		in.Category = CategoryGeneral
	}
	if in.Severity == "" {
		in.Severity = SeverityMedium
	}
	if in.Metadata == nil {
		in.Metadata = make(map[string]any)
	}

	metadataJSON, err := json.Marshal(in.Metadata)
	if err != nil {
		return FeedbackItem{}, fmt.Errorf("failed to marshal metadata: %w", err)
	}

	var item FeedbackItem
	var rawMeta []byte
	err = s.pool.QueryRow(ctx, `
		INSERT INTO feedback_submissions (
			category, title, description, severity, status, user_id, contact_email, device_id, metadata, admin_notes
		) VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, $8, '')
		RETURNING id, category, title, description, severity, status, user_id, contact_email, device_id, metadata, admin_notes, created_at, updated_at
	`, in.Category, in.Title, in.Description, in.Severity, in.UserID, in.ContactEmail, in.DeviceID, metadataJSON).Scan(
		&item.ID, &item.Category, &item.Title, &item.Description, &item.Severity, &item.Status,
		&item.UserID, &item.ContactEmail, &item.DeviceID, &rawMeta, &item.AdminNotes,
		&item.CreatedAt, &item.UpdatedAt,
	)
	if err != nil {
		return FeedbackItem{}, fmt.Errorf("failed to insert feedback: %w", err)
	}

	if len(rawMeta) > 0 {
		_ = json.Unmarshal(rawMeta, &item.Metadata)
	}
	if item.Metadata == nil {
		item.Metadata = make(map[string]any)
	}

	// Lookup user email if user_id is set
	if item.UserID != nil {
		var email string
		if err := s.pool.QueryRow(ctx, `SELECT email FROM users WHERE id = $1`, *item.UserID).Scan(&email); err == nil {
			item.UserEmail = &email
		}
	}

	return item, nil
}

func (s *Store) List(ctx context.Context, f ListFilter) ([]FeedbackItem, int, error) {
	if f.Limit <= 0 {
		f.Limit = 50
	}
	if f.Limit > 100 {
		f.Limit = 100
	}
	if f.Offset < 0 {
		f.Offset = 0
	}

	var whereClauses []string
	var args []any
	argIdx := 1

	if f.Category != "" && f.Category != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("f.category = $%d", argIdx))
		args = append(args, f.Category)
		argIdx++
	}

	if f.Status != "" && f.Status != "all" {
		whereClauses = append(whereClauses, fmt.Sprintf("f.status = $%d", argIdx))
		args = append(args, f.Status)
		argIdx++
	}

	if f.Search != "" {
		pattern := "%" + strings.ToLower(strings.TrimSpace(f.Search)) + "%"
		whereClauses = append(whereClauses, fmt.Sprintf("(LOWER(f.title) LIKE $%d OR LOWER(f.description) LIKE $%d OR LOWER(COALESCE(f.contact_email, '')) LIKE $%d OR LOWER(COALESCE(u.email, '')) LIKE $%d)", argIdx, argIdx, argIdx, argIdx))
		args = append(args, pattern)
		argIdx++
	}

	whereSQL := ""
	if len(whereClauses) > 0 {
		whereSQL = "WHERE " + strings.Join(whereClauses, " AND ")
	}

	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM feedback_submissions f
		LEFT JOIN users u ON f.user_id = u.id
		%s
	`, whereSQL)

	var total int
	if err := s.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("failed to count feedback: %w", err)
	}

	listQuery := fmt.Sprintf(`
		SELECT f.id, f.category, f.title, f.description, f.severity, f.status,
		       f.user_id, u.email as user_email, f.contact_email, f.device_id,
		       f.metadata, f.admin_notes, f.created_at, f.updated_at
		FROM feedback_submissions f
		LEFT JOIN users u ON f.user_id = u.id
		%s
		ORDER BY f.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereSQL, argIdx, argIdx+1)

	args = append(args, f.Limit, f.Offset)

	rows, err := s.pool.Query(ctx, listQuery, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to query feedback: %w", err)
	}
	defer rows.Close()

	items := make([]FeedbackItem, 0)
	for rows.Next() {
		var item FeedbackItem
		var rawMeta []byte
		err := rows.Scan(
			&item.ID, &item.Category, &item.Title, &item.Description, &item.Severity, &item.Status,
			&item.UserID, &item.UserEmail, &item.ContactEmail, &item.DeviceID,
			&rawMeta, &item.AdminNotes, &item.CreatedAt, &item.UpdatedAt,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("failed to scan feedback: %w", err)
		}
		if len(rawMeta) > 0 {
			_ = json.Unmarshal(rawMeta, &item.Metadata)
		}
		if item.Metadata == nil {
			item.Metadata = make(map[string]any)
		}
		items = append(items, item)
	}

	return items, total, rows.Err()
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (FeedbackItem, error) {
	var item FeedbackItem
	var rawMeta []byte
	err := s.pool.QueryRow(ctx, `
		SELECT f.id, f.category, f.title, f.description, f.severity, f.status,
		       f.user_id, u.email as user_email, f.contact_email, f.device_id,
		       f.metadata, f.admin_notes, f.created_at, f.updated_at
		FROM feedback_submissions f
		LEFT JOIN users u ON f.user_id = u.id
		WHERE f.id = $1
	`, id).Scan(
		&item.ID, &item.Category, &item.Title, &item.Description, &item.Severity, &item.Status,
		&item.UserID, &item.UserEmail, &item.ContactEmail, &item.DeviceID,
		&rawMeta, &item.AdminNotes, &item.CreatedAt, &item.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return FeedbackItem{}, ErrNotFound
		}
		return FeedbackItem{}, fmt.Errorf("failed to get feedback %s: %w", id, err)
	}
	if len(rawMeta) > 0 {
		_ = json.Unmarshal(rawMeta, &item.Metadata)
	}
	if item.Metadata == nil {
		item.Metadata = make(map[string]any)
	}
	return item, nil
}

func (s *Store) Update(ctx context.Context, id uuid.UUID, in UpdateInput) (FeedbackItem, error) {
	existing, err := s.GetByID(ctx, id)
	if err != nil {
		return FeedbackItem{}, err
	}

	newStatus := existing.Status
	if in.Status != nil && strings.TrimSpace(*in.Status) != "" {
		newStatus = strings.TrimSpace(*in.Status)
	}

	newSeverity := existing.Severity
	if in.Severity != nil && strings.TrimSpace(*in.Severity) != "" {
		newSeverity = strings.TrimSpace(*in.Severity)
	}

	newAdminNotes := existing.AdminNotes
	if in.AdminNotes != nil {
		newAdminNotes = strings.TrimSpace(*in.AdminNotes)
	}

	var rawMeta []byte
	err = s.pool.QueryRow(ctx, `
		UPDATE feedback_submissions
		SET status = $2, severity = $3, admin_notes = $4, updated_at = NOW()
		WHERE id = $1
		RETURNING id, category, title, description, severity, status, user_id, contact_email, device_id, metadata, admin_notes, created_at, updated_at
	`, id, newStatus, newSeverity, newAdminNotes).Scan(
		&existing.ID, &existing.Category, &existing.Title, &existing.Description, &existing.Severity, &existing.Status,
		&existing.UserID, &existing.ContactEmail, &existing.DeviceID, &rawMeta, &existing.AdminNotes,
		&existing.CreatedAt, &existing.UpdatedAt,
	)
	if err != nil {
		return FeedbackItem{}, fmt.Errorf("failed to update feedback: %w", err)
	}

	if len(rawMeta) > 0 {
		_ = json.Unmarshal(rawMeta, &existing.Metadata)
	}
	return existing, nil
}

func (s *Store) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM feedback_submissions WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("failed to delete feedback: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) GetStats(ctx context.Context) (Stats, error) {
	var st Stats
	err := s.pool.QueryRow(ctx, `
		SELECT
			COUNT(*),
			COUNT(*) FILTER (WHERE status = 'open'),
			COUNT(*) FILTER (WHERE category = 'bug'),
			COUNT(*) FILTER (WHERE category = 'feature_request'),
			COUNT(*) FILTER (WHERE category = 'improvement'),
			COUNT(*) FILTER (WHERE category = 'general'),
			COUNT(*) FILTER (WHERE status = 'resolved')
		FROM feedback_submissions
	`).Scan(&st.Total, &st.Open, &st.Bugs, &st.FeatureRequests, &st.Improvements, &st.General, &st.Resolved)
	if err != nil {
		return Stats{}, fmt.Errorf("failed to get feedback stats: %w", err)
	}
	return st, nil
}
