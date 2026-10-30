package config

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	DefaultHTTPAddr      = ":8080"
	DefaultMaxBodyBytes  = 5 << 20
	DefaultPGMaxConns    = int32(20)
	DefaultWebOrigin     = "http://localhost:5173"
	DefaultPublicBaseURL = "http://localhost:8080"
	DefaultReadTimeout   = 15 * time.Second
	DefaultWriteTimeout  = 0
	DefaultIdleTimeout   = 60 * time.Second
	DefaultShutdownWait  = 15 * time.Second
	DefaultDBPort         = "5432"
	DefaultDBSSLMode      = "disable"
	DefaultTrustedProxies = "127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"
)

type Config struct {
	DatabaseURL    string
	HTTPAddr       string
	AdminAPIKey    string
	WebOrigin      string
	PublicBaseURL  string
	TrustedProxies string
	MaxBodyBytes   int64
	PGMaxConns     int32
	ReadTimeout    time.Duration
	WriteTimeout   time.Duration
	IdleTimeout    time.Duration
	ShutdownWait   time.Duration
}

func Load() (Config, error) {
	dbURL, err := resolveDatabaseURL()
	if err != nil {
		return Config{}, err
	}
	adminKey := os.Getenv("ADMIN_API_KEY")
	if adminKey == "" {
		return Config{}, fmt.Errorf("ADMIN_API_KEY is required")
	}
	cfg := Config{
		DatabaseURL:   dbURL,
		HTTPAddr:      getenv("HTTP_ADDR", DefaultHTTPAddr),
		AdminAPIKey:   adminKey,
		WebOrigin:      getenv("WEB_ORIGIN", DefaultWebOrigin),
		PublicBaseURL:  getenv("PUBLIC_BASE_URL", DefaultPublicBaseURL),
		TrustedProxies: getenv("TRUSTED_PROXIES", DefaultTrustedProxies),
		MaxBodyBytes:   DefaultMaxBodyBytes,
		PGMaxConns:    DefaultPGMaxConns,
		ReadTimeout:   DefaultReadTimeout,
		WriteTimeout:  DefaultWriteTimeout,
		IdleTimeout:   DefaultIdleTimeout,
		ShutdownWait:  DefaultShutdownWait,
	}
	if v := os.Getenv("MAX_BODY_BYTES"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return Config{}, fmt.Errorf("failed to parse MAX_BODY_BYTES: %w", err)
		}
		cfg.MaxBodyBytes = n
	}
	if v := os.Getenv("PG_MAX_CONNS"); v != "" {
		n, err := strconv.ParseInt(v, 10, 32)
		if err != nil {
			return Config{}, fmt.Errorf("failed to parse PG_MAX_CONNS: %w", err)
		}
		cfg.PGMaxConns = int32(n)
	}
	return cfg, nil
}

func resolveDatabaseURL() (string, error) {
	if dbURL := os.Getenv("DATABASE_URL"); dbURL != "" {
		return dbURL, nil
	}
	host := os.Getenv("DB_HOST")
	user := os.Getenv("DB_USER")
	name := os.Getenv("DB_NAME")
	if host == "" || user == "" || name == "" {
		return "", fmt.Errorf("DATABASE_URL is required, or set DB_HOST, DB_USER, and DB_NAME")
	}
	port := getenv("DB_PORT", DefaultDBPort)
	password := os.Getenv("DB_PASSWORD")
	sslmode := getenv("DB_SSLMODE", DefaultDBSSLMode)
	u := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(user, password),
		Host:   host + ":" + port,
		Path:   "/" + name,
	}
	q := u.Query()
	q.Set("sslmode", sslmode)
	u.RawQuery = q.Encode()
	return u.String(), nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func NormalizeOrigin(origin string) string {
	return strings.TrimRight(strings.TrimSpace(origin), "/")
}

func OriginAllowed(allowedCSV, requestOrigin string) bool {
	if allowedCSV == "*" {
		return true
	}
	req := NormalizeOrigin(requestOrigin)
	if req == "" {
		return false
	}
	for _, part := range strings.Split(allowedCSV, ",") {
		if NormalizeOrigin(part) == req {
			return true
		}
	}
	return false
}
