package api_test

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/wireshed/wireshed/internal/api"
)

type stubPinger struct {
	err error
}

func (p stubPinger) Ping(context.Context) error { return p.err }

func TestHealthzReadyWhenDBUp(t *testing.T) {
	env := newTestEnv(t)
	res := env.publicReq(t, http.MethodGet, "/healthz", nil, nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("want 200, got %d", res.StatusCode)
	}
	body, _ := io.ReadAll(res.Body)
	if string(body) != "ok" {
		t.Fatalf("want ok, got %q", body)
	}
}

func TestHealthzUnavailableWhenDBDown(t *testing.T) {
	hub := &fakeHub{}
	srv := api.NewServer(api.Options{
		Hub:          hub,
		Pinger:       stubPinger{err: errors.New("connection refused")},
		Logger:       slog.New(slog.NewTextHandler(io.Discard, nil)),
		AdminKey:     testAdminKey,
		WebOrigin:    "http://localhost:5173",
		PublicBase:   "http://localhost:8080",
		MaxBodyBytes: 1 << 20,
	})
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("want 503, got %d", rec.Code)
	}
	var payload struct {
		Error string `json:"error"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&payload); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if payload.Error != "database unavailable" {
		t.Fatalf("unexpected error: %q", payload.Error)
	}
}
