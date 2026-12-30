package api_test

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/wireshed/wireshed/internal/api"
	"github.com/wireshed/wireshed/internal/auth"
	"github.com/wireshed/wireshed/internal/bridge"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/internal/feedback"
	"github.com/wireshed/wireshed/internal/metrics"
	"github.com/wireshed/wireshed/internal/organization"
	"github.com/wireshed/wireshed/internal/system"
	"github.com/wireshed/wireshed/tests/testutil"

	"github.com/google/uuid"
)

type fakeHub struct {
	mu         sync.Mutex
	hasClients bool
	dispatched []bridge.DispatchEvent
	updated    []bridge.UpdatedFrame
	onAck      bridge.AckHandler
	onConnect  bridge.ConnectHandler
}

func (h *fakeHub) HasClients(string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.hasClients
}

func (h *fakeHub) DispatchToSlug(_ string, ev bridge.DispatchEvent) int {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.dispatched = append(h.dispatched, ev)
	if h.hasClients {
		return 1
	}
	return 0
}

func (h *fakeHub) BroadcastUpdated(_ string, frame bridge.UpdatedFrame) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.updated = append(h.updated, frame)
}

func (h *fakeHub) ServeWS(http.ResponseWriter, *http.Request, string, string) {}

func (h *fakeHub) SetAckHandler(fn bridge.AckHandler) { h.onAck = fn }

func (h *fakeHub) SetConnectHandler(fn bridge.ConnectHandler) { h.onConnect = fn }

func (h *fakeHub) SetDisconnectHandler(bridge.ConnectHandler) {}

func (h *fakeHub) lastDispatch() (bridge.DispatchEvent, bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.dispatched) == 0 {
		return bridge.DispatchEvent{}, false
	}
	return h.dispatched[len(h.dispatched)-1], true
}

func (h *fakeHub) dispatchCount() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.dispatched)
}

type testEnv struct {
	handler       http.Handler
	endpoints     *endpoint.Store
	events        *event.Store
	users         *auth.Store
	system        *system.Store
	metrics       *metrics.Collector
	organizations *organization.Store
	feedback      *feedback.Store
	hub           *fakeHub
	queries       *testutil.QueryCounter
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()
	return newTestEnvWithOrigin(t, "http://localhost:5173")
}

func newTestEnvWithOrigin(t *testing.T, webOrigin string) *testEnv {
	t.Helper()
	pool, queries := testutil.OpenCounted(t)
	testutil.Reset(t, pool)
	hub := &fakeHub{}
	endpoints := endpoint.NewStore(pool)
	events := event.NewStore(pool)
	users := auth.NewStore(pool, "test-jwt-secret")
	systemStore := system.NewStore(pool)
	metricsCollector := metrics.NewCollector(pool, func() int { return 0 })
	organizationStore := organization.NewStore(pool)
	feedbackStore := feedback.NewStore(pool)

	srv := api.NewServer(api.Options{
		Endpoints:     endpoints,
		Events:        events,
		Users:         users,
		System:        systemStore,
		Metrics:       metricsCollector,
		Organizations: organizationStore,
		Feedback:      feedbackStore,
		Hub:           hub,
		Pinger:        pool,
		Logger:        slog.New(slog.NewTextHandler(io.Discard, nil)),
		WebOrigin:     webOrigin,
		PublicBase:    "http://localhost:8080",
		MaxBodyBytes:  1 << 20,
		// httptest requests come from this address, so X-Forwarded-For is honoured.
		TrustedProxies: "192.0.2.1",
	})
	return &testEnv{
		handler:       srv.Handler(),
		endpoints:     endpoints,
		events:        events,
		users:         users,
		system:        systemStore,
		metrics:       metricsCollector,
		organizations: organizationStore,
		feedback:      feedbackStore,
		hub:           hub,
		queries:       queries,
	}
}

func (e *testEnv) adminReq(t *testing.T, method, path string, body io.Reader) *http.Response {
	t.Helper()
	req := httptest.NewRequest(method, path, body)
	req.Header.Set("Authorization", "Bearer "+e.superAdminToken(t))
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return rec.Result()
}

// superAdminToken reuses the existing super admin (only one is allowed) or creates one.
func (e *testEnv) superAdminToken(t *testing.T) string {
	t.Helper()
	ctx := context.Background()
	users, err := e.users.ListUsers(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var admin *auth.User
	for i := range users {
		if users[i].Role == auth.RoleSuperAdmin {
			admin = &users[i]
		}
	}
	if admin == nil {
		u, err := e.users.CreateUser(ctx, "test-super-admin@wireshed.dev", "password123", auth.RoleSuperAdmin)
		if err != nil {
			t.Fatal(err)
		}
		admin = &u
	}
	token, err := e.users.GenerateToken(*admin, false, uuid.Nil)
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func (e *testEnv) authReq(t *testing.T, token, method, path string, body io.Reader) *http.Response {
	t.Helper()
	req := httptest.NewRequest(method, path, body)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return rec.Result()
}

func (e *testEnv) publicReq(t *testing.T, method, path string, body io.Reader, headers map[string]string) *http.Response {
	t.Helper()
	req := httptest.NewRequest(method, path, body)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return rec.Result()
}
