package auth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

const (
	RoleSuperAdmin  = "super_admin"
	RoleUser        = "user"
	DefaultTokenTTL = 24 * time.Hour
	jwtHeaderJSON   = `{"alg":"HS256","typ":"JWT"}`
)

var (
	ErrNotFound         = errors.New("user not found")
	ErrDuplicateEmail   = errors.New("email already registered")
	ErrInvalidAuth      = errors.New("invalid email or password")
	ErrInvalidToken     = errors.New("invalid or expired token")
	ErrForbidden        = errors.New("insufficient permissions")
	ErrSuperAdminExists = errors.New("a super admin already exists")
)

type User struct {
	ID           uuid.UUID `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	IsActive     bool      `json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
}

type Claims struct {
	UserID         uuid.UUID `json:"uid"`
	Email          string    `json:"email"`
	Role           string    `json:"role"`
	IsImpersonated bool      `json:"imp,omitempty"`
	OriginalAdmin  uuid.UUID `json:"oad,omitempty"`
	ExpiresAt      int64     `json:"exp"`
}

type Store struct {
	pool      *pgxpool.Pool
	jwtSecret []byte
}

func NewStore(pool *pgxpool.Pool, jwtSecret string) *Store {
	if jwtSecret == "" {
		jwtSecret = "wireshed-default-jwt-secret-do-not-use-prod"
	}
	return &Store{
		pool:      pool,
		jwtSecret: []byte(jwtSecret),
	}
}

func (s *Store) CountSuperAdmins(ctx context.Context) (int, error) {
	var count int
	err := s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users WHERE role = $1`, RoleSuperAdmin).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("failed to count super admins: %w", err)
	}
	return count, nil
}

func (s *Store) CreateUser(ctx context.Context, email, password, role string) (User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || len(password) < 6 {
		return User{}, fmt.Errorf("invalid email or password length: %w", ErrInvalidAuth)
	}
	if role == RoleSuperAdmin {
		var count int
		_ = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users WHERE role = $1`, RoleSuperAdmin).Scan(&count)
		if count > 0 {
			return User{}, ErrSuperAdminExists
		}
	} else {
		role = RoleUser
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return User{}, fmt.Errorf("failed to hash password: %w", err)
	}
	u := User{
		ID:           uuid.New(),
		Email:        email,
		PasswordHash: string(hash),
		Role:         role,
		IsActive:     true,
	}
	err = s.pool.QueryRow(ctx, `
		INSERT INTO users (id, email, password_hash, role, is_active)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING created_at
	`, u.ID, u.Email, u.PasswordHash, u.Role, u.IsActive).Scan(&u.CreatedAt)
	if err != nil {
		if strings.Contains(err.Error(), "idx_users_email") || (strings.Contains(err.Error(), "unique") && strings.Contains(err.Error(), "email")) {
			return User{}, ErrDuplicateEmail
		}
		if strings.Contains(err.Error(), "idx_users_single_super_admin") || strings.Contains(err.Error(), "super_admin") {
			return User{}, ErrSuperAdminExists
		}
		return User{}, fmt.Errorf("failed to insert user: %w", err)
	}
	return u, nil
}

func (s *Store) Authenticate(ctx context.Context, email, password string) (User, string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	u, err := s.GetByEmail(ctx, email)
	if err != nil {
		return User{}, "", ErrInvalidAuth
	}
	if !u.IsActive {
		return User{}, "", ErrForbidden
	}
	if err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)); err != nil {
		return User{}, "", ErrInvalidAuth
	}
	token, err := s.GenerateToken(u, false, uuid.Nil)
	if err != nil {
		return User{}, "", fmt.Errorf("failed to sign token: %w", err)
	}
	return u, token, nil
}

func (s *Store) GetByEmail(ctx context.Context, email string) (User, error) {
	var u User
	err := s.pool.QueryRow(ctx, `
		SELECT id, email, password_hash, role, is_active, created_at
		FROM users
		WHERE email = $1
	`, strings.ToLower(strings.TrimSpace(email))).Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Role, &u.IsActive, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return User{}, ErrNotFound
		}
		return User{}, fmt.Errorf("failed to query user by email: %w", err)
	}
	return u, nil
}

func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (User, error) {
	var u User
	err := s.pool.QueryRow(ctx, `
		SELECT id, email, password_hash, role, is_active, created_at
		FROM users
		WHERE id = $1
	`, id).Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Role, &u.IsActive, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return User{}, ErrNotFound
		}
		return User{}, fmt.Errorf("failed to query user by id: %w", err)
	}
	return u, nil
}

func (s *Store) ListUsers(ctx context.Context) ([]User, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, email, password_hash, role, is_active, created_at
		FROM users
		ORDER BY created_at DESC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed to list users: %w", err)
	}
	defer rows.Close()
	users := make([]User, 0)
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.Role, &u.IsActive, &u.CreatedAt); err != nil {
			return nil, fmt.Errorf("failed to scan user: %w", err)
		}
		users = append(users, u)
	}
	return users, rows.Err()
}

// Impersonate issues an impersonation token on behalf of a JWT-authenticated
// super admin. adminID must identify an active super admin; it is never
// treated as implicitly authorized.
func (s *Store) Impersonate(ctx context.Context, adminID, targetUserID uuid.UUID) (User, string, error) {
	admin, err := s.GetByID(ctx, adminID)
	if err != nil {
		return User{}, "", fmt.Errorf("admin not found: %w", err)
	}
	if admin.Role != RoleSuperAdmin || !admin.IsActive {
		return User{}, "", ErrForbidden
	}
	if adminID == targetUserID {
		return User{}, "", ErrForbidden
	}
	return s.issueImpersonationToken(ctx, targetUserID, adminID)
}

// ImpersonateAsSystem issues an impersonation token on behalf of the
// process-level admin API key. Callers MUST have already verified the key
// (see adminOnly) before calling this; it performs no additional role check.
func (s *Store) ImpersonateAsSystem(ctx context.Context, targetUserID uuid.UUID) (User, string, error) {
	return s.issueImpersonationToken(ctx, targetUserID, uuid.Nil)
}

func (s *Store) issueImpersonationToken(ctx context.Context, targetUserID, originalAdmin uuid.UUID) (User, string, error) {
	target, err := s.GetByID(ctx, targetUserID)
	if err != nil {
		return User{}, "", fmt.Errorf("target user not found: %w", err)
	}
	token, err := s.GenerateToken(target, true, originalAdmin)
	if err != nil {
		return User{}, "", fmt.Errorf("failed to generate impersonation token: %w", err)
	}
	return target, token, nil
}

func (s *Store) GenerateToken(u User, isImpersonated bool, originalAdmin uuid.UUID) (string, error) {
	claims := Claims{
		UserID:         u.ID,
		Email:          u.Email,
		Role:           u.Role,
		IsImpersonated: isImpersonated,
		OriginalAdmin:  originalAdmin,
		ExpiresAt:      time.Now().Add(DefaultTokenTTL).Unix(),
	}
	hdr := base64.RawURLEncoding.EncodeToString([]byte(jwtHeaderJSON))
	claimsBytes, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("failed to marshal claims: %w", err)
	}
	payload := base64.RawURLEncoding.EncodeToString(claimsBytes)
	signingInput := hdr + "." + payload
	mac := hmac.New(sha256.New, s.jwtSecret)
	mac.Write([]byte(signingInput))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + sig, nil
}

func (s *Store) ParseToken(tokenStr string) (Claims, error) {
	parts := strings.Split(tokenStr, ".")
	if len(parts) != 3 {
		return Claims{}, ErrInvalidToken
	}
	signingInput := parts[0] + "." + parts[1]
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return Claims{}, ErrInvalidToken
	}
	mac := hmac.New(sha256.New, s.jwtSecret)
	mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)
	if !hmac.Equal(sig, expectedSig) {
		return Claims{}, ErrInvalidToken
	}
	claimsBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return Claims{}, ErrInvalidToken
	}
	var claims Claims
	if err := json.Unmarshal(claimsBytes, &claims); err != nil {
		return Claims{}, ErrInvalidToken
	}
	if time.Now().Unix() > claims.ExpiresAt {
		return Claims{}, ErrInvalidToken
	}
	return claims, nil
}
