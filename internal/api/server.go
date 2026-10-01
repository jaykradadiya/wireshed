package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/bridge"
	"github.com/wireshed/wireshed/internal/config"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
)

const (
	adminHeaderKey           = "X-Admin-Key"
	defaultEventPageSize     = 50
	healthPingTimeout        = 2 * time.Second
	testPayloadJSON          = `{"event":"payment.succeeded","id":"evt_test_123","amount":4999}`
	hopByHopHeaderConnection = "Connection"
)

type EndpointStore interface {
	Create(ctx context.Context, in endpoint.CreateInput) (endpoint.Endpoint, error)
	List(ctx context.Context) ([]endpoint.Endpoint, error)
	GetByID(ctx context.Context, id uuid.UUID) (endpoint.Endpoint, error)
	GetBySlug(ctx context.Context, slug string) (endpoint.Endpoint, error)
	GetActiveBySlug(ctx context.Context, slug string) (endpoint.Endpoint, error)
	Update(ctx context.Context, id uuid.UUID, in endpoint.UpdateInput) (endpoint.Endpoint, error)
	Delete(ctx context.Context, id uuid.UUID) error
}

type EventStore interface {
	CreateReceived(ctx context.Context, in event.CreateInput) (event.Event, error)
	MarkForwarding(ctx context.Context, id uuid.UUID) error
	MarkQueued(ctx context.Context, id uuid.UUID, lastError string) error
	MarkInspectOnly(ctx context.Context, id uuid.UUID, lastError string) error
	RecordAck(ctx context.Context, in event.AckInput) (event.Event, error)
	GetByID(ctx context.Context, id uuid.UUID) (event.Event, error)
	ListByEndpoint(ctx context.Context, endpointID uuid.UUID, limit, offset int) ([]event.Event, error)
	ListPendingForEndpoint(ctx context.Context, endpointID uuid.UUID, limit int) ([]event.Event, error)
	ListAttempts(ctx context.Context, eventID uuid.UUID) ([]event.Attempt, error)
	Delete(ctx context.Context, id uuid.UUID) error
}

type Dispatcher interface {
	HasClients(slug string) bool
	DispatchToSlug(slug string, ev bridge.DispatchEvent) int
	BroadcastUpdated(slug string, frame bridge.UpdatedFrame)
	ServeWS(w http.ResponseWriter, r *http.Request, slug, forwardTo string)
	SetAckHandler(fn bridge.AckHandler)
	SetConnectHandler(fn bridge.ConnectHandler)
}

type Pinger interface {
	Ping(ctx context.Context) error
}

type Server struct {
	endpoints    EndpointStore
	events       EventStore
	hub          Dispatcher
	pinger       Pinger
	logger       *slog.Logger
	adminKey     string
	webOrigin    string
	publicBase   string
	maxBodyBytes int64
	mux          *http.ServeMux
}

type Options struct {
	Endpoints    EndpointStore
	Events       EventStore
	Hub          Dispatcher
	Pinger       Pinger
	Logger       *slog.Logger
	AdminKey     string
	WebOrigin    string
	PublicBase   string
	MaxBodyBytes int64
}

func NewServer(opts Options) *Server {
	s := &Server{
		endpoints:    opts.Endpoints,
		events:       opts.Events,
		hub:          opts.Hub,
		pinger:       opts.Pinger,
		logger:       opts.Logger,
		adminKey:     opts.AdminKey,
		webOrigin:    opts.WebOrigin,
		publicBase:   strings.TrimRight(opts.PublicBase, "/"),
		maxBodyBytes: opts.MaxBodyBytes,
		mux:          http.NewServeMux(),
	}
	s.routes()
	s.hub.SetAckHandler(s.handleAck)
	s.hub.SetConnectHandler(s.handleBridgeConnect)
	return s
}

func (s *Server) Handler() http.Handler {
	return s.withCORS(s.mux)
}

func (s *Server) routes() {
	s.mux.HandleFunc("POST /h/{slug}", s.handleIngest)
	s.mux.HandleFunc("POST /v1/endpoints", s.admin(s.handleCreateEndpoint))
	s.mux.HandleFunc("GET /v1/endpoints", s.admin(s.handleListEndpoints))
	s.mux.HandleFunc("PATCH /v1/endpoints/{id}", s.admin(s.handlePatchEndpoint))
	s.mux.HandleFunc("DELETE /v1/endpoints/{id}", s.admin(s.handleDeleteEndpoint))
	s.mux.HandleFunc("GET /v1/endpoints/{slug}/events", s.admin(s.handleListEvents))
	s.mux.HandleFunc("POST /v1/endpoints/{slug}/test", s.admin(s.handleTestEvent))
	s.mux.HandleFunc("GET /v1/events/{id}", s.admin(s.handleGetEvent))
	s.mux.HandleFunc("DELETE /v1/events/{id}", s.admin(s.handleDeleteEvent))
	s.mux.HandleFunc("POST /v1/events/{id}/replay", s.admin(s.handleReplayEvent))
	s.mux.HandleFunc("GET /v1/bridge", s.handleBridge)
	s.mux.HandleFunc("GET /healthz", s.handleHealthz)
}

func (s *Server) handleHealthz(w http.ResponseWriter, r *http.Request) {
	if s.pinger != nil {
		ctx, cancel := context.WithTimeout(r.Context(), healthPingTimeout)
		defer cancel()
		if err := s.pinger.Ping(ctx); err != nil {
			s.logger.Error("healthz database ping failed", "error", err)
			writeError(w, http.StatusServiceUnavailable, "database unavailable")
			return
		}
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("ok"))
}

func (s *Server) admin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get(adminHeaderKey) != s.adminKey {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		next(w, r)
	}
}

func (s *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if config.OriginAllowed(s.webOrigin, origin) {
			w.Header().Set("Access-Control-Allow-Origin", config.NormalizeOrigin(origin))
			w.Header().Set("Vary", "Origin")
			reqHeaders := r.Header.Get("Access-Control-Request-Headers")
			if reqHeaders != "" {
				w.Header().Set("Access-Control-Allow-Headers", reqHeaders)
			} else {
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Admin-Key, *")
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleIngest(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	ep, err := s.endpoints.GetActiveBySlug(r.Context(), slug)
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		s.logger.Error("failed to resolve endpoint", "error", err)
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, s.maxBodyBytes)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload too large")
			return
		}
		writeError(w, http.StatusBadRequest, "failed to read body")
		return
	}
	ev, err := s.events.CreateReceived(r.Context(), event.CreateInput{
		ID:          uuid.New(),
		EndpointID:  ep.ID,
		Method:      r.Method,
		Path:        r.URL.Path,
		Headers:     flattenHeaders(r.Header),
		QueryParams: flattenQuery(r.URL.Query()),
		RawBody:     raw,
		ContentType: r.Header.Get("Content-Type"),
		IPAddress:   clientIP(r),
	})
	if err != nil {
		s.logger.Error("failed to store event", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to store event")
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"event_id": ev.ID.String(),
		"status":   "accepted",
	})
	s.forwardEvent(ep, ev)
}

func (s *Server) forwardEvent(ep endpoint.Endpoint, ev event.Event) {
	ctx := context.Background()
	if strings.TrimSpace(ep.ForwardTo) == "" {
		if err := s.events.MarkInspectOnly(ctx, ev.ID, "forward_to not set — event stored for inspection only"); err != nil {
			s.logger.Error("failed to mark inspect-only", "error", err, "event_id", ev.ID)
		}
		s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
			EventID:          ev.ID,
			ForwardingStatus: event.StatusReceived,
			AttemptCount:     ev.AttemptCount,
			LastError:        strPtr("forward_to not set — event stored for inspection only"),
		})
		return
	}
	if err := s.events.MarkForwarding(ctx, ev.ID); err != nil {
		s.logger.Error("failed to mark forwarding", "error", err, "event_id", ev.ID)
	}
	headers := map[string]string{}
	_ = json.Unmarshal(ev.Headers, &headers)
	query := map[string]string{}
	_ = json.Unmarshal(ev.QueryParams, &query)
	sent := s.hub.DispatchToSlug(ep.Slug, bridge.DispatchEvent{
		EventID:     ev.ID,
		Method:      ev.Method,
		Path:        ev.Path,
		Headers:     headers,
		QueryParams: query,
		RawBody:     ev.RawBody,
		ForwardTo:   ep.ForwardTo,
	})
	status := event.StatusForwarding
	if sent == 0 {
		if err := s.events.MarkQueued(ctx, ev.ID, "no bridge clients connected"); err != nil {
			s.logger.Error("failed to mark queued", "error", err, "event_id", ev.ID)
		}
		status = event.StatusQueued
	}
	s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
		EventID:          ev.ID,
		ForwardingStatus: status,
		AttemptCount:     ev.AttemptCount,
	})
}

func strPtr(v string) *string {
	return &v
}

func (s *Server) handleAck(ack bridge.AckFrame, forwardTo string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	updated, err := s.events.RecordAck(ctx, event.AckInput{
		EventID:        ack.EventID,
		EndpointTarget: forwardTo,
		StatusCode:     ack.StatusCode,
		Headers:        ack.Headers,
		Body:           ack.Body,
		DurationMs:     ack.DurationMs,
		Error:          ack.Error,
	})
	if err != nil {
		s.logger.Error("failed to record ack", "error", err, "event_id", ack.EventID)
		return
	}
	ep, err := s.endpoints.GetByID(ctx, updated.EndpointID)
	if err != nil {
		return
	}
	s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
		EventID:          updated.ID,
		ForwardingStatus: updated.ForwardingStatus,
		AttemptCount:     updated.AttemptCount,
		ForwardedAt:      updated.ForwardedAt,
		LastError:        updated.LastError,
	})
}

func (s *Server) handleBridgeConnect(slug string) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	ep, err := s.endpoints.GetBySlug(ctx, slug)
	if err != nil {
		return
	}
	pending, err := s.events.ListPendingForEndpoint(ctx, ep.ID, event.DefaultReconnectFlushLimit)
	if err != nil {
		s.logger.Error("failed to list pending events", "error", err)
		return
	}
	for _, ev := range pending {
		s.forwardEvent(ep, ev)
	}
}

func (s *Server) handleBridge(w http.ResponseWriter, r *http.Request) {
	slug := r.URL.Query().Get("slug")
	token := r.URL.Query().Get("token")
	if slug == "" || token == "" {
		writeError(w, http.StatusBadRequest, "slug and token required")
		return
	}
	ep, err := s.endpoints.GetActiveBySlug(r.Context(), slug)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "invalid bridge credentials")
		return
	}
	if ep.SecretKey != token {
		writeError(w, http.StatusUnauthorized, "invalid bridge credentials")
		return
	}
	s.hub.ServeWS(w, r, ep.Slug, ep.ForwardTo)
}

func (s *Server) handleCreateEndpoint(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name      string `json:"name"`
		Slug      string `json:"slug"`
		ForwardTo string `json:"forward_to"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		writeError(w, http.StatusBadRequest, "name required")
		return
	}
	ep, err := s.endpoints.Create(r.Context(), endpoint.CreateInput{
		Name:      body.Name,
		Slug:      body.Slug,
		ForwardTo: strings.TrimSpace(body.ForwardTo),
	})
	if err != nil {
		s.logger.Error("failed to create endpoint", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to create endpoint")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"endpoint":   ep,
		"public_url": s.publicBase + "/h/" + ep.Slug,
	})
}

func (s *Server) handleListEndpoints(w http.ResponseWriter, r *http.Request) {
	list, err := s.endpoints.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list endpoints")
		return
	}
	type item struct {
		endpoint.Endpoint
		PublicURL string `json:"public_url"`
	}
	out := make([]item, 0, len(list))
	for _, ep := range list {
		out = append(out, item{Endpoint: ep, PublicURL: s.publicBase + "/h/" + ep.Slug})
	}
	writeJSON(w, http.StatusOK, map[string]any{"endpoints": out})
}

func (s *Server) handlePatchEndpoint(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	var body struct {
		Name      *string `json:"name"`
		ForwardTo *string `json:"forward_to"`
		IsActive  *bool   `json:"is_active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	ep, err := s.endpoints.Update(r.Context(), id, endpoint.UpdateInput{
		Name:      body.Name,
		ForwardTo: body.ForwardTo,
		IsActive:  body.IsActive,
	})
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update endpoint")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"endpoint":   ep,
		"public_url": s.publicBase + "/h/" + ep.Slug,
	})
}

func (s *Server) handleDeleteEndpoint(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	if err := s.endpoints.Delete(r.Context(), id); err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		s.logger.Error("failed to delete endpoint", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to delete endpoint")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListEvents(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	ep, err := s.endpoints.GetBySlug(r.Context(), slug)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
	if limit <= 0 {
		limit = defaultEventPageSize
	}
	list, err := s.events.ListByEndpoint(r.Context(), ep.ID, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": list})
}

func (s *Server) handleGetEvent(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ev, err := s.events.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, event.ErrNotFound) {
			writeError(w, http.StatusNotFound, "event not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to get event")
		return
	}
	attempts, err := s.events.ListAttempts(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get attempts")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"event": ev, "attempts": attempts})
}

func (s *Server) handleDeleteEvent(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	if err := s.events.Delete(r.Context(), id); err != nil {
		if errors.Is(err, event.ErrNotFound) {
			writeError(w, http.StatusNotFound, "event not found")
			return
		}
		s.logger.Error("failed to delete event", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to delete event")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleReplayEvent(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ev, err := s.events.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, event.ErrNotFound) {
			writeError(w, http.StatusNotFound, "event not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to get event")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), ev.EndpointID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to resolve endpoint")
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"event_id": ev.ID.String(),
		"status":   "replaying",
	})
	s.forwardEvent(ep, ev)
}

func (s *Server) handleTestEvent(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	ep, err := s.endpoints.GetActiveBySlug(r.Context(), slug)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	raw := []byte(testPayloadJSON)
	ev, err := s.events.CreateReceived(r.Context(), event.CreateInput{
		ID:          uuid.New(),
		EndpointID:  ep.ID,
		Method:      http.MethodPost,
		Path:        "/h/" + ep.Slug,
		Headers:     map[string]string{"content-type": "application/json"},
		QueryParams: map[string]string{},
		RawBody:     raw,
		ContentType: "application/json",
		IPAddress:   "test",
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create test event")
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"event_id": ev.ID.String(),
		"status":   "accepted",
	})
	s.forwardEvent(ep, ev)
}

func flattenHeaders(h http.Header) map[string]string {
	out := make(map[string]string, len(h))
	for k, vals := range h {
		if strings.EqualFold(k, hopByHopHeaderConnection) {
			continue
		}
		out[strings.ToLower(k)] = strings.Join(vals, ",")
	}
	return out
}

func flattenQuery(q map[string][]string) map[string]string {
	out := make(map[string]string, len(q))
	for k, vals := range q {
		out[k] = strings.Join(vals, ",")
	}
	return out
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
