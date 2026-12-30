package api

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/auth"
	"github.com/wireshed/wireshed/internal/bridge"
	"github.com/wireshed/wireshed/internal/config"
	"github.com/wireshed/wireshed/internal/endpoint"
	"github.com/wireshed/wireshed/internal/event"
	"github.com/wireshed/wireshed/internal/feedback"
	"github.com/wireshed/wireshed/internal/metrics"
	"github.com/wireshed/wireshed/internal/organization"
	"github.com/wireshed/wireshed/internal/system"
)

const (
	endpointTokenHeaderKey   = "X-Endpoint-Token"
	workspaceTokenHeaderKey  = "X-Workspace-Token"
	deviceIDHeaderKey        = "X-Device-ID"
	defaultEventPageSize     = 50
	healthPingTimeout        = 2 * time.Second
	testPayloadJSON          = `{"event":"payment.succeeded","id":"evt_test_123","amount":4999}`
	hopByHopHeaderConnection = "Connection"
)

type EndpointStore interface {
	Create(ctx context.Context, in endpoint.CreateInput) (endpoint.Endpoint, error)
	List(ctx context.Context) ([]endpoint.Endpoint, error)
	ListAll(ctx context.Context) ([]endpoint.Endpoint, error)
	ListByUser(ctx context.Context, userID uuid.UUID) ([]endpoint.Endpoint, error)
	ListByDevice(ctx context.Context, deviceID string) ([]endpoint.Endpoint, error)
	ListByUserAndDevice(ctx context.Context, userID uuid.UUID, deviceID string) ([]endpoint.Endpoint, error)
	ListByWorkspace(ctx context.Context, workspaceID uuid.UUID) ([]endpoint.Endpoint, error)
	ClaimDeviceEndpoints(ctx context.Context, deviceID string, userID uuid.UUID, workspaceID *uuid.UUID) (int64, error)
	GetByID(ctx context.Context, id uuid.UUID) (endpoint.Endpoint, error)
	GetBySlug(ctx context.Context, slug string) (endpoint.Endpoint, error)
	GetActiveBySlug(ctx context.Context, slug string) (endpoint.Endpoint, error)
	Update(ctx context.Context, id uuid.UUID, in endpoint.UpdateInput) (endpoint.Endpoint, error)
	Delete(ctx context.Context, id uuid.UUID) error
	GetForIngest(ctx context.Context, slug, maxEventsKey string) (endpoint.IngestTarget, error)
	ConsumeRateLimit(ctx context.Context, endpointID uuid.UUID, limit int) (bool, error)
	ListIPRules(ctx context.Context, endpointID uuid.UUID) ([]endpoint.IPRule, error)
	ReplaceIPRules(ctx context.Context, endpointID uuid.UUID, rules []endpoint.IPRule) error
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
	ListTimeline(ctx context.Context, eventID uuid.UUID) ([]event.TimelineEntry, error)
	AddTimeline(ctx context.Context, eventID uuid.UUID, kind, message string, metadata any) error
	SearchByEndpoint(ctx context.Context, endpointID uuid.UUID, filter event.SearchFilter) ([]event.Event, error)
	ListDue(ctx context.Context, limit int) ([]event.Event, error)
	DeadLetterExpired(ctx context.Context) (int64, error)
	ReclaimStaleForwarding(ctx context.Context, olderThan time.Duration) ([]uuid.UUID, error)
	HasOlderInFlight(ctx context.Context, endpointID uuid.UUID, before time.Time) (bool, error)
	ListDeadLettered(ctx context.Context, endpointID uuid.UUID, limit, offset int) ([]event.Event, error)
	CountDeadLettered(ctx context.Context, endpointID uuid.UUID) (int, error)
	DiscardDeadLettered(ctx context.Context, endpointID uuid.UUID, ids []uuid.UUID) (int64, error)
	RequeueDeadLettered(ctx context.Context, endpointID uuid.UUID, ids []uuid.UUID, windowHours int) (int64, error)
	CreateReplayJob(ctx context.Context, endpointID uuid.UUID, requestedBy *uuid.UUID, filter event.SearchFilter) (event.ReplayJob, error)
	GetReplayJob(ctx context.Context, id uuid.UUID) (event.ReplayJob, error)
	ListReplayJobsForEndpoint(ctx context.Context, endpointID uuid.UUID, limit int) ([]event.ReplayJob, error)
	ClaimReplayJob(ctx context.Context) (event.ReplayJob, bool, error)
	NextReplayJobEvents(ctx context.Context, jobID uuid.UUID, limit int) ([]event.Event, error)
	MarkReplayEventDispatched(ctx context.Context, jobID, eventID uuid.UUID, dispatchErr string) error
	FinishReplayJob(ctx context.Context, jobID uuid.UUID, status string) error
	CountPendingReplayJobEvents(ctx context.Context, jobID uuid.UUID) (int, error)
	PruneOldestBounded(ctx context.Context, endpointID uuid.UUID, limit, batchCap int) (int64, error)
	PruneEndpointToLimit(ctx context.Context, endpointID uuid.UUID, limit int) (int64, error)
	DeleteExcessEventsByEndpoint(ctx context.Context, defaultLimit int) (int64, error)
	GetEndpointStats(ctx context.Context, endpointIDs ...uuid.UUID) (map[uuid.UUID]event.EndpointStats, error)
}

type UserStore interface {
	CreateUser(ctx context.Context, email, password, role string) (auth.User, error)
	Authenticate(ctx context.Context, email, password string) (auth.User, string, error)
	GetByID(ctx context.Context, id uuid.UUID) (auth.User, error)
	ListUsers(ctx context.Context) ([]auth.User, error)
	Impersonate(ctx context.Context, adminID, targetUserID uuid.UUID) (auth.User, string, error)
	ParseToken(tokenStr string) (auth.Claims, error)
	CountSuperAdmins(ctx context.Context) (int, error)
}

type SystemStore interface {
	List(ctx context.Context) (map[string]any, error)
	Set(ctx context.Context, key string, value any) error
	GetInt(ctx context.Context, key string, fallback int) int
}

type MetricsCollector interface {
	Collect(ctx context.Context) (metrics.SystemMetrics, error)
}

type OrganizationStore interface {
	ProvisionPersonal(ctx context.Context, userID uuid.UUID, email string) (organization.Organization, organization.Workspace, error)
	ListForUser(ctx context.Context, userID uuid.UUID) ([]organization.Organization, error)
	ListAll(ctx context.Context) ([]organization.Organization, error)
	ListMembers(ctx context.Context, orgID uuid.UUID) ([]organization.Member, error)
	RoleForUser(ctx context.Context, orgID, userID uuid.UUID) (string, error)
	SetMemberRole(ctx context.Context, orgID, actorID, userID uuid.UUID, role string) error
	CreateInvitation(ctx context.Context, orgID, actorID uuid.UUID, role, email string) (organization.Invitation, string, error)
	AcceptInvitation(ctx context.Context, token string, userID uuid.UUID, userEmail string) (uuid.UUID, error)
	Audit(ctx context.Context, orgID *uuid.UUID, actorID *uuid.UUID, action, resource string, resourceID *uuid.UUID, reason string) error
	ResolveDefaultWorkspace(ctx context.Context, userID uuid.UUID) (uuid.UUID, error)
	WorkspaceBelongsToUser(ctx context.Context, workspaceID, userID uuid.UUID) (orgID uuid.UUID, role string, err error)
	GetWorkspace(ctx context.Context, workspaceID uuid.UUID) (organization.Workspace, error)
	CreateWorkspace(ctx context.Context, orgID uuid.UUID, name string) (organization.Workspace, error)
	ListWorkspaces(ctx context.Context, orgID uuid.UUID) ([]organization.Workspace, error)
	UpdateWorkspace(ctx context.Context, workspaceID uuid.UUID, in organization.UpdateWorkspaceInput) (organization.Workspace, error)
	DeleteWorkspace(ctx context.Context, workspaceID uuid.UUID) error
	CreateAPIToken(ctx context.Context, workspaceID, actorID uuid.UUID, name string, scopes []string, endpointIDs []uuid.UUID) (organization.APIToken, string, error)
	ListAPITokens(ctx context.Context, workspaceID uuid.UUID) ([]organization.APIToken, error)
	RevokeAPIToken(ctx context.Context, tokenID uuid.UUID) error
	WorkspaceIDForAPIToken(ctx context.Context, tokenID uuid.UUID) (uuid.UUID, error)
	ValidateAPIToken(ctx context.Context, raw string) (organization.TokenContext, error)
	AuditWithInput(ctx context.Context, in organization.AuditInput) error
	ListAudit(ctx context.Context, orgID uuid.UUID, f organization.AuditFilter) ([]organization.AuditEntry, int, error)
	GetOrganization(ctx context.Context, orgID uuid.UUID) (organization.Organization, error)
	SetOrganizationActive(ctx context.Context, orgID uuid.UUID, active bool) error
	TransferOwnership(ctx context.Context, orgID, fromUserID, toUserID uuid.UUID) error
	ListWorkspacesForUser(ctx context.Context, orgID, userID uuid.UUID) ([]organization.Workspace, error)
	ListWorkspaceMembers(ctx context.Context, workspaceID uuid.UUID) ([]organization.WorkspaceMember, error)
	AddWorkspaceMember(ctx context.Context, workspaceID, userID uuid.UUID, role string) (organization.WorkspaceMember, error)
	SetWorkspaceMemberRole(ctx context.Context, workspaceID, actorID, userID uuid.UUID, role string) error
	RemoveWorkspaceMember(ctx context.Context, workspaceID, actorID, userID uuid.UUID) error
}

type FeedbackStore interface {
	Create(ctx context.Context, in feedback.CreateInput) (feedback.FeedbackItem, error)
	List(ctx context.Context, f feedback.ListFilter) ([]feedback.FeedbackItem, int, error)
	GetByID(ctx context.Context, id uuid.UUID) (feedback.FeedbackItem, error)
	Update(ctx context.Context, id uuid.UUID, in feedback.UpdateInput) (feedback.FeedbackItem, error)
	Delete(ctx context.Context, id uuid.UUID) error
	GetStats(ctx context.Context) (feedback.Stats, error)
}

type Dispatcher interface {
	HasClients(slug string) bool
	DispatchToSlug(slug string, ev bridge.DispatchEvent) int
	BroadcastUpdated(slug string, frame bridge.UpdatedFrame)
	ServeWS(w http.ResponseWriter, r *http.Request, slug, forwardTo string)
	SetAckHandler(fn bridge.AckHandler)
	SetConnectHandler(fn bridge.ConnectHandler)
	SetDisconnectHandler(fn bridge.ConnectHandler)
}

type Pinger interface {
	Ping(ctx context.Context) error
}

type Server struct {
	endpoints     EndpointStore
	events        EventStore
	users         UserStore
	system        SystemStore
	metrics       MetricsCollector
	organizations OrganizationStore
	feedback      FeedbackStore
	hub           Dispatcher
	pinger        Pinger
	logger        *slog.Logger
	evictor       *event.Evictor
	webOrigin       string
	publicBase      string
	maxBodyBytes    int64
	trustedIPs      []netip.Addr
	trustedPrefixes []netip.Prefix
	mux             *http.ServeMux
	waitersMu       sync.Mutex
	waiters         map[uuid.UUID]chan bridge.AckFrame
	wakeScheduler   chan struct{}
}

type Options struct {
	Endpoints      EndpointStore
	Events         EventStore
	Users          UserStore
	System         SystemStore
	Metrics        MetricsCollector
	Organizations  OrganizationStore
	Feedback       FeedbackStore
	Hub            Dispatcher
	Pinger         Pinger
	Logger         *slog.Logger
	Evictor        *event.Evictor
	WebOrigin      string
	PublicBase     string
	TrustedProxies string
	MaxBodyBytes   int64
}

func parseTrustedProxies(csv string) (ips []netip.Addr, prefixes []netip.Prefix) {
	if strings.TrimSpace(csv) == "" {
		csv = "127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"
	}
	for _, part := range strings.Split(csv, ",") {
		p := strings.TrimSpace(part)
		if p == "" {
			continue
		}
		if prefix, err := netip.ParsePrefix(p); err == nil {
			prefixes = append(prefixes, prefix)
		} else if addr, err := netip.ParseAddr(p); err == nil {
			ips = append(ips, addr.Unmap())
		}
	}
	return ips, prefixes
}

func NewServer(opts Options) *Server {
	trustedIPs, trustedPrefixes := parseTrustedProxies(opts.TrustedProxies)
	s := &Server{
		endpoints:       opts.Endpoints,
		events:          opts.Events,
		users:           opts.Users,
		system:          opts.System,
		metrics:         opts.Metrics,
		organizations:   opts.Organizations,
		feedback:        opts.Feedback,
		hub:             opts.Hub,
		pinger:          opts.Pinger,
		logger:          opts.Logger,
		evictor:         opts.Evictor,
		webOrigin:       opts.WebOrigin,
		publicBase:      strings.TrimRight(opts.PublicBase, "/"),
		trustedIPs:      trustedIPs,
		trustedPrefixes: trustedPrefixes,
		maxBodyBytes:    opts.MaxBodyBytes,
		waiters:         make(map[uuid.UUID]chan bridge.AckFrame),
		mux:             http.NewServeMux(),
		wakeScheduler:   make(chan struct{}, 1),
	}
	s.routes()
	s.hub.SetAckHandler(s.handleAck)
	s.hub.SetConnectHandler(s.handleBridgeConnect)
	s.hub.SetDisconnectHandler(s.handleBridgeDisconnect)
	return s
}

func (s *Server) triggerScheduler() {
	if s.wakeScheduler == nil {
		return
	}
	select {
	case s.wakeScheduler <- struct{}{}:
	default:
	}
}

func (s *Server) Handler() http.Handler {
	return s.withCORS(s.mux)
}

// RunDeliveryScheduler drives persisted retries while the browser bridge remains
// the delivery transport. A due event remains queued if no receiver is online.
// Uses a 15-second baseline ticker (and immediate wakeScheduler signals) to prevent
// excessive database query egress over remote TLS connections.
func (s *Server) RunDeliveryScheduler(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		s.processDueDeliveries(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-s.wakeScheduler:
		}
	}
}

const staleForwardingTimeout = 30 * time.Second

func (s *Server) processDueDeliveries(ctx context.Context) {
	if ids, err := s.events.ReclaimStaleForwarding(ctx, staleForwardingTimeout); err != nil {
		s.logger.Error("failed to reclaim stale forwarding events", "error", err)
	} else {
		for _, id := range ids {
			ev, err := s.events.GetByID(ctx, id)
			if err == nil {
				s.logger.Warn("stale delivery reclaimed", "event_id", id, "endpoint_id", ev.EndpointID)
			}
		}
	}
	if n, err := s.events.DeadLetterExpired(ctx); err != nil {
		s.logger.Error("failed to expire delivery window", "error", err)
	} else if n > 0 {
		s.logger.Info("dead-lettered expired deliveries", "count", n)
	}
	due, err := s.events.ListDue(ctx, 100)
	if err != nil {
		s.logger.Error("failed to list due deliveries", "error", err)
		return
	}
	epMap := make(map[uuid.UUID]endpoint.Endpoint)
	for _, ev := range due {
		ep, ok := epMap[ev.EndpointID]
		if !ok {
			var err error
			ep, err = s.endpoints.GetByID(ctx, ev.EndpointID)
			if err != nil {
				continue
			}
			epMap[ev.EndpointID] = ep
		}
		if ep.IsPaused || !s.hub.HasClients(ep.Slug) {
			continue
		}
		s.logger.Info("delivery retry due", "event_id", ev.ID, "endpoint_id", ep.ID, "attempt", ev.AttemptCount+1)
		s.forwardEvent(ep, ev)
	}
	s.processReplayJobs(ctx)
}

const replayJobBatchSize = 25

// processReplayJobs claims one pending/running replay job per tick and
// dispatches a small batch of its events, so a large replay is throttled
// across ticks instead of saturating a single browser tab's fetch
// concurrency. strict_ordering is respected via forwardEvent's own guard.
func (s *Server) processReplayJobs(ctx context.Context) {
	for attempt := 0; attempt < 5; attempt++ {
		job, ok, err := s.events.ClaimReplayJob(ctx)
		if err != nil {
			s.logger.Error("failed to claim replay job", "error", err)
			return
		}
		if !ok {
			return
		}
		ep, err := s.endpoints.GetByID(ctx, job.EndpointID)
		if err != nil {
			_ = s.events.FinishReplayJob(ctx, job.ID, event.ReplayJobFailed)
			return
		}
		if ep.IsPaused || !s.hub.HasClients(ep.Slug) {
			return
		}
		batch, err := s.events.NextReplayJobEvents(ctx, job.ID, replayJobBatchSize)
		if err != nil {
			s.logger.Error("failed to list next replay job events", "error", err, "job_id", job.ID)
			return
		}
		for _, ev := range batch {
			if err := s.events.AddTimeline(ctx, ev.ID, "replay_requested", "Bulk replay job requested delivery", map[string]string{"job_id": job.ID.String()}); err != nil {
				s.logger.Error("failed to record bulk replay request", "event_id", ev.ID, "job_id", job.ID, "error", err)
			}
			s.logger.Info("bulk replay dispatch", "event_id", ev.ID, "endpoint_id", ep.ID, "job_id", job.ID)
			dispatchErr := ""
			if !s.forwardEvent(ep, ev) {
				dispatchErr = "no bridge clients connected or waiting for prior delivery"
			}
			if err := s.events.MarkReplayEventDispatched(ctx, job.ID, ev.ID, dispatchErr); err != nil {
				s.logger.Error("failed to mark replay event dispatched", "error", err, "job_id", job.ID)
			}
		}
		pending, err := s.events.CountPendingReplayJobEvents(ctx, job.ID)
		if err != nil {
			s.logger.Error("failed to count pending replay job events", "error", err, "job_id", job.ID)
			return
		}
		if pending == 0 {
			if err := s.events.FinishReplayJob(ctx, job.ID, event.ReplayJobCompleted); err != nil {
				s.logger.Error("failed to finish replay job", "error", err, "job_id", job.ID)
			}
		}
		return
	}
}

func (s *Server) routes() {
	s.mux.HandleFunc("/h/{slug}", s.handleIngest)
	s.mux.HandleFunc("POST /v1/auth/signup", s.handleSignup)
	s.mux.HandleFunc("POST /v1/auth/login", s.handleLogin)
	s.mux.HandleFunc("GET /v1/auth/me", s.handleMe)
	s.mux.HandleFunc("POST /v1/endpoints/claim", s.handleClaimEndpoints)
	s.mux.HandleFunc("GET /v1/organizations", s.handleListOrganizations)
	s.mux.HandleFunc("GET /v1/organizations/{id}/members", s.handleListOrganizationMembers)
	s.mux.HandleFunc("POST /v1/organizations/{id}/invitations", s.handleCreateInvitation)
	s.mux.HandleFunc("PATCH /v1/organizations/{id}/members/{userID}", s.handleSetOrganizationMemberRole)
	s.mux.HandleFunc("POST /v1/invitations/accept", s.handleAcceptInvitation)
	s.mux.HandleFunc("POST /v1/organizations/{id}/workspaces", s.handleCreateWorkspace)
	s.mux.HandleFunc("GET /v1/organizations/{id}/workspaces", s.handleListWorkspaces)
	s.mux.HandleFunc("PATCH /v1/workspaces/{id}", s.handleUpdateWorkspace)
	s.mux.HandleFunc("DELETE /v1/workspaces/{id}", s.handleDeleteWorkspace)
	s.mux.HandleFunc("GET /v1/workspaces/{id}/members", s.handleListWorkspaceMembers)
	s.mux.HandleFunc("POST /v1/workspaces/{id}/members", s.handleAddWorkspaceMember)
	s.mux.HandleFunc("PATCH /v1/workspaces/{id}/members/{userID}", s.handleSetWorkspaceMemberRole)
	s.mux.HandleFunc("DELETE /v1/workspaces/{id}/members/{userID}", s.handleRemoveWorkspaceMember)
	s.mux.HandleFunc("POST /v1/workspaces/{id}/tokens", s.handleCreateWorkspaceToken)
	s.mux.HandleFunc("GET /v1/workspaces/{id}/tokens", s.handleListWorkspaceTokens)
	s.mux.HandleFunc("DELETE /v1/workspace-tokens/{id}", s.handleRevokeWorkspaceToken)
	s.mux.HandleFunc("GET /v1/organizations/{id}/audit-log", s.handleListAuditLog)
	s.mux.HandleFunc("GET /v1/organizations/{id}", s.handleGetOrganization)
	s.mux.HandleFunc("POST /v1/organizations/{id}/disable", s.handleDisableOrganization)
	s.mux.HandleFunc("POST /v1/organizations/{id}/restore", s.handleRestoreOrganization)
	s.mux.HandleFunc("POST /v1/organizations/{id}/transfer-ownership", s.handleTransferOwnership)

	s.mux.HandleFunc("GET /v1/admin/metrics", s.adminOnly(s.handleAdminMetrics))
	s.mux.HandleFunc("GET /v1/admin/users", s.adminOnly(s.handleAdminUsers))
	s.mux.HandleFunc("POST /v1/admin/users/{id}/impersonate", s.adminOnly(s.handleAdminImpersonate))
	s.mux.HandleFunc("GET /v1/admin/config", s.adminOnly(s.handleAdminGetConfig))
	s.mux.HandleFunc("PATCH /v1/admin/config", s.adminOnly(s.handleAdminPatchConfig))
	s.mux.HandleFunc("POST /v1/admin/prune", s.adminOnly(s.handleAdminTriggerPrune))
	s.mux.HandleFunc("GET /v1/admin/endpoints", s.adminOnly(s.handleAdminEndpoints))
	s.mux.HandleFunc("GET /v1/admin/organizations", s.adminOnly(s.handleAdminOrganizations))
	s.mux.HandleFunc("GET /v1/admin/feedback", s.adminOnly(s.handleAdminListFeedback))
	s.mux.HandleFunc("GET /v1/admin/feedback/stats", s.adminOnly(s.handleAdminFeedbackStats))
	s.mux.HandleFunc("PATCH /v1/admin/feedback/{id}", s.adminOnly(s.handleAdminUpdateFeedback))
	s.mux.HandleFunc("DELETE /v1/admin/feedback/{id}", s.adminOnly(s.handleAdminDeleteFeedback))

	s.mux.HandleFunc("POST /v1/feedback", s.handleCreateFeedback)
	s.mux.HandleFunc("POST /v1/endpoints", s.handleCreateEndpoint)
	s.mux.HandleFunc("GET /v1/endpoints", s.handleListEndpoints)
	s.mux.HandleFunc("GET /v1/endpoints/{slug}", s.handleGetEndpointBySlug)
	s.mux.HandleFunc("PATCH /v1/endpoints/{id}", s.handlePatchEndpoint)
	s.mux.HandleFunc("DELETE /v1/endpoints/{id}", s.handleDeleteEndpoint)
	s.mux.HandleFunc("POST /v1/endpoints/{id}/prune", s.handleEndpointPrune)
	s.mux.HandleFunc("GET /v1/endpoints/{slug}/events", s.handleListEvents)
	s.mux.HandleFunc("GET /v1/endpoints/{slug}/events/search", s.handleSearchEvents)
	s.mux.HandleFunc("GET /v1/endpoints/{id}/ip-rules", s.handleListIPRules)
	s.mux.HandleFunc("PUT /v1/endpoints/{id}/ip-rules", s.handleReplaceIPRules)
	s.mux.HandleFunc("POST /v1/endpoints/{slug}/test", s.handleTestEvent)
	s.mux.HandleFunc("GET /v1/events/{id}", s.handleGetEvent)
	s.mux.HandleFunc("GET /v1/events/{id}/timeline", s.handleEventTimeline)
	s.mux.HandleFunc("DELETE /v1/events/{id}", s.handleDeleteEvent)
	s.mux.HandleFunc("POST /v1/events/{id}/replay", s.handleReplayEvent)
	s.mux.HandleFunc("GET /v1/endpoints/{slug}/dead-letters", s.handleListDeadLetters)
	s.mux.HandleFunc("POST /v1/endpoints/{slug}/dead-letters/discard", s.handleDiscardDeadLetters)
	s.mux.HandleFunc("POST /v1/endpoints/{slug}/dead-letters/requeue", s.handleRequeueDeadLetters)
	s.mux.HandleFunc("POST /v1/endpoints/{slug}/replays", s.handleCreateReplayJob)
	s.mux.HandleFunc("GET /v1/endpoints/{slug}/replays", s.handleListReplayJobs)
	s.mux.HandleFunc("GET /v1/replays/{id}", s.handleGetReplayJob)
	s.mux.HandleFunc("GET /v1/bridge", s.handleBridge)
	s.mux.HandleFunc("GET /healthz", s.handleHealthz)
}

func (s *Server) extractClaims(r *http.Request) *auth.Claims {
	if s.users == nil {
		return nil
	}
	authHeader := r.Header.Get("Authorization")
	var token string
	if strings.HasPrefix(authHeader, "Bearer ") {
		token = strings.TrimPrefix(authHeader, "Bearer ")
	} else if qToken := r.URL.Query().Get("auth_token"); qToken != "" {
		token = qToken
	} else {
		return nil
	}
	claims, err := s.users.ParseToken(token)
	if err != nil {
		return nil
	}
	user, err := s.users.GetByID(r.Context(), claims.UserID)
	if err != nil || !user.IsActive {
		return nil
	}
	return &claims
}

// extractTokenContext resolves an X-Workspace-Token header to its workspace
// scope. Returns nil if the header is absent or the token is invalid/revoked.
func (s *Server) extractTokenContext(r *http.Request) *organization.TokenContext {
	if s.organizations == nil {
		return nil
	}
	token := r.Header.Get(workspaceTokenHeaderKey)
	if token == "" {
		return nil
	}
	tc, err := s.organizations.ValidateAPIToken(r.Context(), token)
	if err != nil {
		return nil
	}
	return &tc
}

func tokenAllows(tc *organization.TokenContext, scope string, endpointID uuid.UUID) bool {
	if tc == nil {
		return false
	}
	hasScope := false
	for _, sc := range tc.Scopes {
		if sc == scope {
			hasScope = true
			break
		}
	}
	if !hasScope {
		return false
	}
	if len(tc.EndpointIDs) == 0 {
		return true
	}
	for _, id := range tc.EndpointIDs {
		if id == endpointID {
			return true
		}
	}
	return false
}

func (s *Server) isSuperAdmin(r *http.Request) bool {
	claims := s.extractClaims(r)
	return claims != nil && claims.Role == auth.RoleSuperAdmin
}

func (s *Server) canMutateEndpoint(r *http.Request, ep endpoint.Endpoint) bool {
	if s.isSuperAdmin(r) {
		return true
	}
	claims := s.extractClaims(r)
	if claims != nil && ep.UserID != nil && claims.UserID == *ep.UserID {
		return true
	}
	token := r.Header.Get(endpointTokenHeaderKey)
	if token == "" {
		token = r.URL.Query().Get("token")
	}
	if token != "" && subtle.ConstantTimeCompare([]byte(token), []byte(ep.SecretKey)) == 1 {
		return true
	}
	deviceID := r.Header.Get(deviceIDHeaderKey)
	if deviceID == "" {
		deviceID = r.URL.Query().Get("device_id")
	}
	if ep.UserID == nil && deviceID != "" && ep.DeviceID != "" && deviceID == ep.DeviceID {
		return true
	}
	if claims != nil && ep.WorkspaceID != nil && s.organizations != nil {
		_, role, err := s.organizations.WorkspaceBelongsToUser(r.Context(), *ep.WorkspaceID, claims.UserID)
		if err == nil && (role == organization.RoleOwner || role == organization.RoleAdmin || role == organization.RoleDeveloper) {
			return true
		}
	}
	if ep.WorkspaceID != nil {
		tc := s.extractTokenContext(r)
		if tc != nil && tc.WorkspaceID == *ep.WorkspaceID &&
			tokenAllows(tc, organization.ScopeEndpointsWrite, ep.ID) {
			return true
		}
	}
	return false
}

func (s *Server) canAccessEndpoint(r *http.Request, ep endpoint.Endpoint) bool {
	if s.canMutateEndpoint(r, ep) {
		return true
	}
	if ep.Visibility == endpoint.VisibilityPublic {
		return true
	}
	claims := s.extractClaims(r)
	if claims != nil && ep.WorkspaceID != nil && s.organizations != nil {
		if _, _, err := s.organizations.WorkspaceBelongsToUser(r.Context(), *ep.WorkspaceID, claims.UserID); err == nil {
			return true
		}
	}
	if ep.WorkspaceID != nil {
		tc := s.extractTokenContext(r)
		if tc != nil && tc.WorkspaceID == *ep.WorkspaceID &&
			(tokenAllows(tc, organization.ScopeEndpointsRead, ep.ID) || tokenAllows(tc, organization.ScopeEventsRead, ep.ID) ||
				tokenAllows(tc, organization.ScopeEndpointsWrite, ep.ID) || tokenAllows(tc, organization.ScopeEventsWrite, ep.ID)) {
			return true
		}
	}
	return false
}

func (s *Server) adminOnly(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.isSuperAdmin(r) {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		next(w, r)
	}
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
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Endpoint-Token, X-Workspace-Token, X-Device-ID, Authorization, *")
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			// Chrome Private Network Access: public HTTPS → localhost requires this.
			if r.Header.Get("Access-Control-Request-Private-Network") == "true" {
				w.Header().Set("Access-Control-Allow-Private-Network", "true")
			}
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleSignup(w http.ResponseWriter, r *http.Request) {
	if s.users == nil {
		writeError(w, http.StatusNotImplemented, "auth not enabled")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	role := auth.RoleUser
	adminCount, _ := s.users.CountSuperAdmins(r.Context())
	if adminCount == 0 {
		role = auth.RoleSuperAdmin
	} else if body.Role == auth.RoleSuperAdmin {
		writeError(w, http.StatusForbidden, "only one super admin allowed in system")
		return
	}
	u, err := s.users.CreateUser(r.Context(), body.Email, body.Password, role)
	if err != nil {
		if errors.Is(err, auth.ErrDuplicateEmail) {
			writeError(w, http.StatusConflict, "email already registered")
			return
		}
		if errors.Is(err, auth.ErrSuperAdminExists) {
			writeError(w, http.StatusForbidden, "only one super admin allowed in system")
			return
		}
		writeError(w, http.StatusBadRequest, "failed to register user: min 6 chars password")
		return
	}
	if s.organizations != nil {
		if _, _, err := s.organizations.ProvisionPersonal(r.Context(), u.ID, u.Email); err != nil {
			s.logger.Error("failed to provision personal organization", "error", err, "user_id", u.ID)
			writeError(w, http.StatusInternalServerError, "failed to provision personal workspace")
			return
		}
	}
	_, token, err := s.users.Authenticate(r.Context(), body.Email, body.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to authenticate after signup")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"user":  u,
		"token": token,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if s.users == nil {
		writeError(w, http.StatusNotImplemented, "auth not enabled")
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	u, token, err := s.users.Authenticate(r.Context(), body.Email, body.Password)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":  u,
		"token": token,
	})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	claims := s.extractClaims(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	u, err := s.users.GetByID(r.Context(), claims.UserID)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":           u,
		"claims":         claims,
		"is_impersonate": claims.IsImpersonated,
	})
}

func (s *Server) handleClaimEndpoints(w http.ResponseWriter, r *http.Request) {
	claims := s.extractClaims(r)
	if claims == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	deviceID := r.Header.Get(deviceIDHeaderKey)
	if deviceID == "" {
		writeError(w, http.StatusBadRequest, "X-Device-ID required")
		return
	}
	var workspaceID *uuid.UUID
	if s.organizations != nil {
		ws, err := s.organizations.ResolveDefaultWorkspace(r.Context(), claims.UserID)
		if err != nil {
			s.logger.Error("failed to resolve default workspace for claim", "error", err)
			writeError(w, http.StatusInternalServerError, "failed to claim endpoints")
			return
		}
		workspaceID = &ws
	}
	claimed, err := s.endpoints.ClaimDeviceEndpoints(r.Context(), deviceID, claims.UserID, workspaceID)
	if err != nil {
		s.logger.Error("failed to claim endpoints", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to claim endpoints")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"claimed": claimed})
}

func (s *Server) requireOrganizationRole(r *http.Request, orgID uuid.UUID, allowed ...string) (*auth.Claims, bool) {
	if s.isSuperAdmin(r) {
		return s.extractClaims(r), true
	}
	claims := s.extractClaims(r)
	if claims == nil || s.organizations == nil {
		return nil, false
	}
	role, err := s.organizations.RoleForUser(r.Context(), orgID, claims.UserID)
	if err != nil {
		return nil, false
	}
	for _, candidate := range allowed {
		if role == candidate {
			return claims, true
		}
	}
	return nil, false
}

func (s *Server) requireWorkspaceRole(r *http.Request, workspaceID uuid.UUID, allowed ...string) (*auth.Claims, uuid.UUID, bool) {
	if s.organizations == nil {
		return nil, uuid.Nil, false
	}
	if s.isSuperAdmin(r) {
		ws, err := s.organizations.GetWorkspace(r.Context(), workspaceID)
		if err != nil {
			return nil, uuid.Nil, false
		}
		return s.extractClaims(r), ws.OrganizationID, true
	}
	claims := s.extractClaims(r)
	if claims == nil {
		return nil, uuid.Nil, false
	}
	orgID, role, err := s.organizations.WorkspaceBelongsToUser(r.Context(), workspaceID, claims.UserID)
	if err != nil {
		return nil, uuid.Nil, false
	}
	for _, candidate := range allowed {
		if role == candidate {
			return claims, orgID, true
		}
	}
	return nil, uuid.Nil, false
}

func (s *Server) handleListOrganizations(w http.ResponseWriter, r *http.Request) {
	claims := s.extractClaims(r)
	if claims == nil || s.organizations == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	items, err := s.organizations.ListForUser(r.Context(), claims.UserID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list organizations")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"organizations": items})
}

func (s *Server) handleListOrganizationMembers(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	if _, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin, organization.RoleDeveloper, organization.RoleViewer); !ok {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	items, err := s.organizations.ListMembers(r.Context(), orgID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list members")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": items})
}

func (s *Server) handleCreateWorkspace(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	ws, err := s.organizations.CreateWorkspace(r.Context(), orgID, body.Name)
	if err != nil {
		if errors.Is(err, organization.ErrDuplicateName) {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &ws.ID, ActorUserID: &claims.UserID, Action: "workspace.created", ResourceType: "workspace", ResourceID: &ws.ID})
	writeJSON(w, http.StatusCreated, map[string]any{"workspace": ws})
}

func (s *Server) handleListWorkspaces(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin, organization.RoleDeveloper, organization.RoleViewer)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	items, err := s.organizations.ListWorkspacesForUser(r.Context(), orgID, claims.UserID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list workspaces")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"workspaces": items})
}

func (s *Server) handleUpdateWorkspace(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Name           *string `json:"name"`
		RetentionHours *int    `json:"retention_hours"`
		ClearRetention bool    `json:"clear_retention"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	ws, err := s.organizations.UpdateWorkspace(r.Context(), workspaceID, organization.UpdateWorkspaceInput{
		Name:           body.Name,
		RetentionHours: body.RetentionHours,
		ClearRetention: body.ClearRetention,
	})
	if err != nil {
		if errors.Is(err, organization.ErrDuplicateName) {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &ws.ID, ActorUserID: &claims.UserID, Action: "workspace.updated", ResourceType: "workspace", ResourceID: &ws.ID})
	writeJSON(w, http.StatusOK, map[string]any{"workspace": ws})
}

func (s *Server) handleDeleteWorkspace(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := s.organizations.DeleteWorkspace(r.Context(), workspaceID); err != nil {
		if errors.Is(err, organization.ErrWorkspaceNotEmpty) {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: nil, ActorUserID: &claims.UserID, Action: "workspace.deleted", ResourceType: "workspace", ResourceID: &workspaceID})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleCreateWorkspaceToken(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Name        string      `json:"name"`
		Scopes      []string    `json:"scopes"`
		EndpointIDs []uuid.UUID `json:"endpoint_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	t, token, err := s.organizations.CreateAPIToken(r.Context(), workspaceID, claims.UserID, body.Name, body.Scopes, body.EndpointIDs)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &workspaceID, ActorUserID: &claims.UserID, Action: "api_token.created", ResourceType: "workspace_api_token", ResourceID: &t.ID})
	writeJSON(w, http.StatusCreated, map[string]any{"token": t, "secret": token})
}

func (s *Server) handleListWorkspaceTokens(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	if _, _, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin); !ok {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	items, err := s.organizations.ListAPITokens(r.Context(), workspaceID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list workspace tokens")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tokens": items})
}

func (s *Server) handleListWorkspaceMembers(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	if _, _, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin, organization.RoleDeveloper, organization.RoleViewer); !ok {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	items, err := s.organizations.ListWorkspaceMembers(r.Context(), workspaceID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list workspace members")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": items})
}

func (s *Server) handleAddWorkspaceMember(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		UserID uuid.UUID `json:"user_id"`
		Role   string    `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	member, err := s.organizations.AddWorkspaceMember(r.Context(), workspaceID, body.UserID, body.Role)
	if err != nil {
		if errors.Is(err, organization.ErrNotOrgMember) || errors.Is(err, organization.ErrAlreadyWorkspaceMember) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &workspaceID, ActorUserID: &claims.UserID, Action: "workspace_member.added", ResourceType: "workspace_member", ResourceID: &body.UserID})
	writeJSON(w, http.StatusCreated, map[string]any{"member": member})
}

func (s *Server) handleSetWorkspaceMemberRole(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	targetUserID, err := uuid.Parse(r.PathValue("userID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Role string `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := s.organizations.SetWorkspaceMemberRole(r.Context(), workspaceID, claims.UserID, targetUserID, body.Role); err != nil {
		if errors.Is(err, organization.ErrCannotChangeOwnRole) || errors.Is(err, organization.ErrProtectedWorkspaceMember) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		if err.Error() == "forbidden" {
			writeError(w, http.StatusForbidden, "forbidden")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &workspaceID, ActorUserID: &claims.UserID, Action: "workspace_member.role_changed", ResourceType: "workspace_member", ResourceID: &targetUserID})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRemoveWorkspaceMember(w http.ResponseWriter, r *http.Request) {
	workspaceID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	targetUserID, err := uuid.Parse(r.PathValue("userID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := s.organizations.RemoveWorkspaceMember(r.Context(), workspaceID, claims.UserID, targetUserID); err != nil {
		if errors.Is(err, organization.ErrCannotRemoveSelf) || errors.Is(err, organization.ErrProtectedWorkspaceMember) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		if err.Error() == "forbidden" {
			writeError(w, http.StatusForbidden, "forbidden")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &workspaceID, ActorUserID: &claims.UserID, Action: "workspace_member.removed", ResourceType: "workspace_member", ResourceID: &targetUserID})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRevokeWorkspaceToken(w http.ResponseWriter, r *http.Request) {
	tokenID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid token id")
		return
	}
	workspaceID, err := s.organizations.WorkspaceIDForAPIToken(r.Context(), tokenID)
	if err != nil {
		writeError(w, http.StatusNotFound, "token not found")
		return
	}
	claims, orgID, ok := s.requireWorkspaceRole(r, workspaceID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := s.organizations.RevokeAPIToken(r.Context(), tokenID); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to revoke workspace token")
		return
	}
	_ = s.organizations.AuditWithInput(r.Context(), organization.AuditInput{OrganizationID: &orgID, WorkspaceID: &workspaceID, ActorUserID: &claims.UserID, Action: "api_token.revoked", ResourceType: "workspace_api_token", ResourceID: &tokenID})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListAuditLog(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	if _, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin); !ok {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	q := r.URL.Query()
	var filter organization.AuditFilter
	if v := q.Get("workspace_id"); v != "" {
		if id, err := uuid.Parse(v); err == nil {
			filter.WorkspaceID = &id
		}
	}
	if v := q.Get("actor_user_id"); v != "" {
		if id, err := uuid.Parse(v); err == nil {
			filter.ActorUserID = &id
		}
	}
	if v := q.Get("resource_id"); v != "" {
		if id, err := uuid.Parse(v); err == nil {
			filter.ResourceID = &id
		}
	}
	filter.ResourceType = q.Get("resource_type")
	filter.Action = q.Get("action")
	if v := q.Get("since"); v != "" {
		if t, err := time.Parse(time.RFC3339, v); err == nil {
			filter.Since = &t
		}
	}
	if v := q.Get("until"); v != "" {
		if t, err := time.Parse(time.RFC3339, v); err == nil {
			filter.Until = &t
		}
	}
	filter.Limit, _ = strconv.Atoi(q.Get("limit"))
	filter.Offset, _ = strconv.Atoi(q.Get("offset"))
	entries, total, err := s.organizations.ListAudit(r.Context(), orgID, filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list audit log")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"entries": entries, "total": total, "limit": filter.Limit, "offset": filter.Offset})
}

func (s *Server) handleGetOrganization(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	if _, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin, organization.RoleDeveloper, organization.RoleViewer); !ok {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	org, err := s.organizations.GetOrganization(r.Context(), orgID)
	if err != nil {
		writeError(w, http.StatusNotFound, "organization not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"organization": org})
}

func (s *Server) handleDisableOrganization(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if err := s.organizations.SetOrganizationActive(r.Context(), orgID, false); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "organization.disabled", "organization", &orgID, body.Reason)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRestoreOrganization(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if err := s.organizations.SetOrganizationActive(r.Context(), orgID, true); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "organization.restored", "organization", &orgID, body.Reason)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleTransferOwnership(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		NewOwnerUserID uuid.UUID `json:"new_owner_user_id"`
		Reason         string    `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	fromUserID := claims.UserID
	if s.isSuperAdmin(r) {
		fromUserID = uuid.Nil
	}
	if err := s.organizations.TransferOwnership(r.Context(), orgID, fromUserID, body.NewOwnerUserID); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	reason := body.Reason
	if claims.IsImpersonated {
		reason = strings.TrimSpace(reason + " (performed while impersonating)")
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "organization.ownership_transferred", "organization", &orgID, reason)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleCreateInvitation(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Role  string `json:"role"`
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	invite, token, err := s.organizations.CreateInvitation(r.Context(), orgID, claims.UserID, body.Role, body.Email)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "invitation.created", "organization_invitation", &invite.ID, "")
	writeJSON(w, http.StatusCreated, map[string]any{"invitation": invite, "token": token})
}

func (s *Server) handleAcceptInvitation(w http.ResponseWriter, r *http.Request) {
	claims := s.extractClaims(r)
	if claims == nil || s.organizations == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var body struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Token) == "" {
		writeError(w, http.StatusBadRequest, "invite token required")
		return
	}
	orgID, err := s.organizations.AcceptInvitation(r.Context(), body.Token, claims.UserID, claims.Email)
	if err != nil {
		if errors.Is(err, organization.ErrInviteEmailMismatch) {
			writeError(w, http.StatusForbidden, "invitation is for a different email address")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid or expired invitation")
		return
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "invitation.accepted", "organization", &orgID, "")
	writeJSON(w, http.StatusOK, map[string]any{"organization_id": orgID})
}

func (s *Server) handleSetOrganizationMemberRole(w http.ResponseWriter, r *http.Request) {
	orgID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid organization id")
		return
	}
	claims, ok := s.requireOrganizationRole(r, orgID, organization.RoleOwner, organization.RoleAdmin)
	if !ok || claims == nil {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	userID, err := uuid.Parse(r.PathValue("userID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	var body struct {
		Role   string `json:"role"`
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := s.organizations.SetMemberRole(r.Context(), orgID, claims.UserID, userID, body.Role); err != nil {
		if errors.Is(err, organization.ErrCannotChangeOwnRole) || errors.Is(err, organization.ErrCannotChangeOwner) {
			writeError(w, http.StatusForbidden, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = s.organizations.Audit(r.Context(), &orgID, &claims.UserID, "member.role_changed", "organization_member", &userID, body.Reason)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminMetrics(w http.ResponseWriter, r *http.Request) {
	if s.metrics == nil {
		writeError(w, http.StatusNotImplemented, "metrics not enabled")
		return
	}
	m, err := s.metrics.Collect(r.Context())
	if err != nil {
		s.logger.Error("failed to collect metrics", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to collect metrics")
		return
	}
	writeJSON(w, http.StatusOK, m)
}

func (s *Server) handleAdminUsers(w http.ResponseWriter, r *http.Request) {
	if s.users == nil {
		writeError(w, http.StatusNotImplemented, "users not enabled")
		return
	}
	users, err := s.users.ListUsers(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list users")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

func (s *Server) handleAdminImpersonate(w http.ResponseWriter, r *http.Request) {
	claims := s.extractClaims(r)
	targetID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	target, token, err := s.users.Impersonate(r.Context(), claims.UserID, targetID)
	if err != nil {
		status := http.StatusBadRequest
		switch {
		case errors.Is(err, auth.ErrForbidden):
			status = http.StatusForbidden
		case errors.Is(err, auth.ErrNotFound):
			status = http.StatusNotFound
		}
		writeError(w, status, err.Error())
		return
	}
	_ = s.organizations.Audit(r.Context(), nil, &claims.UserID, "user.impersonated", "user", &targetID, "")
	writeJSON(w, http.StatusOK, map[string]any{
		"target_user": target,
		"token":       token,
	})
}

func (s *Server) handleAdminGetConfig(w http.ResponseWriter, r *http.Request) {
	if s.system == nil {
		writeError(w, http.StatusNotImplemented, "system configs not enabled")
		return
	}
	configs, err := s.system.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list configs")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"configs": configs})
}

func (s *Server) handleAdminPatchConfig(w http.ResponseWriter, r *http.Request) {
	if s.system == nil {
		writeError(w, http.StatusNotImplemented, "system configs not enabled")
		return
	}
	var body map[string]any
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	for k, v := range body {
		if err := s.system.Set(r.Context(), k, v); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to set config "+k)
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

func (s *Server) handleAdminTriggerPrune(w http.ResponseWriter, r *http.Request) {
	isAsync := r.URL.Query().Get("async") == "true"
	targetLimit := 100
	if s.system != nil {
		targetLimit = s.system.GetInt(r.Context(), "max_events_per_endpoint", 100)
	}
	if customLimitStr := r.URL.Query().Get("limit"); customLimitStr != "" {
		if val, err := strconv.Atoi(customLimitStr); err == nil && val > 0 {
			targetLimit = val
		}
	}

	if isAsync {
		go func() {
			bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
			defer cancel()
			_, _ = s.events.DeleteExcessEventsByEndpoint(bgCtx, targetLimit)
		}()

		writeJSON(w, http.StatusAccepted, map[string]any{
			"status":       "triggered",
			"message":      "Event store pruning initiated in background",
			"triggered_at": time.Now().UTC(),
		})
		return
	}

	start := time.Now()
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	deletedExcess, err := s.events.DeleteExcessEventsByEndpoint(ctx, targetLimit)
	if err != nil {
		s.logger.Error("manual admin prune failed", "error", err)
		writeError(w, http.StatusInternalServerError, "pruning routine failed")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":                "completed",
		"deleted_excess_events": deletedExcess,
		"duration_ms":           time.Since(start).Milliseconds(),
		"effective_limit":       targetLimit,
		"triggered_at":          start.UTC(),
	})
}

func (s *Server) handleEndpointPrune(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid endpoint id")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to get endpoint")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}

	limit := 100
	if ep.MaxStoredEvents != nil && *ep.MaxStoredEvents > 0 {
		limit = *ep.MaxStoredEvents
	} else if s.system != nil {
		limit = s.system.GetInt(r.Context(), "max_events_per_endpoint", 100)
	}

	start := time.Now()
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	deleted, err := s.events.PruneEndpointToLimit(ctx, ep.ID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to prune endpoint")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":         "completed",
		"endpoint_id":    ep.ID,
		"deleted_events": deleted,
		"duration_ms":    time.Since(start).Milliseconds(),
	})
}

type endpointWithPublicURL struct {
	endpoint.Endpoint
	PublicURL string              `json:"public_url"`
	Stats     event.EndpointStats `json:"stats"`
}

func (s *Server) endpointWithStats(ctx context.Context, ep endpoint.Endpoint) endpointWithPublicURL {
	st := event.EndpointStats{SuccessRate: 100.0}
	if s.events != nil {
		if m, err := s.events.GetEndpointStats(ctx, ep.ID); err == nil {
			if val, ok := m[ep.ID]; ok {
				st = val
			}
		}
	}
	return endpointWithPublicURL{
		Endpoint:  ep,
		PublicURL: s.publicBase + "/h/" + ep.Slug,
		Stats:     st,
	}
}

func (s *Server) endpointsWithStats(ctx context.Context, list []endpoint.Endpoint) []endpointWithPublicURL {
	epIDs := make([]uuid.UUID, 0, len(list))
	for _, ep := range list {
		epIDs = append(epIDs, ep.ID)
	}
	var statsMap map[uuid.UUID]event.EndpointStats
	if s.events != nil && len(epIDs) > 0 {
		statsMap, _ = s.events.GetEndpointStats(ctx, epIDs...)
	}
	out := make([]endpointWithPublicURL, 0, len(list))
	for _, ep := range list {
		st := event.EndpointStats{SuccessRate: 100.0}
		if statsMap != nil {
			if val, ok := statsMap[ep.ID]; ok {
				st = val
			}
		}
		out = append(out, endpointWithPublicURL{
			Endpoint:  ep,
			PublicURL: s.publicBase + "/h/" + ep.Slug,
			Stats:     st,
		})
	}
	return out
}

func (s *Server) handleAdminEndpoints(w http.ResponseWriter, r *http.Request) {
	list, err := s.endpoints.ListAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list all endpoints")
		return
	}
	out := s.endpointsWithStats(r.Context(), list)

	var fleetStats event.EndpointStats
	fleetStats.SuccessRate = 100.0
	for _, ep := range out {
		fleetStats.TotalEvents += ep.Stats.TotalEvents
		fleetStats.TotalAttempts += ep.Stats.TotalAttempts
		fleetStats.Forwarded += ep.Stats.Forwarded
		fleetStats.Failed += ep.Stats.Failed
		fleetStats.Retriggered += ep.Stats.Retriggered
	}
	if attempted := fleetStats.Forwarded + fleetStats.Failed; attempted > 0 {
		fleetStats.SuccessRate = math.Round((float64(fleetStats.Forwarded)/float64(attempted))*1000) / 10
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"endpoints":       out,
		"total_analytics": fleetStats,
	})
}

func (s *Server) handleAdminOrganizations(w http.ResponseWriter, r *http.Request) {
	if s.organizations == nil {
		writeError(w, http.StatusServiceUnavailable, "organizations unavailable")
		return
	}
	list, err := s.organizations.ListAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list all organizations")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"organizations": list})
}

func (s *Server) handleCreateFeedback(w http.ResponseWriter, r *http.Request) {
	if s.feedback == nil {
		writeError(w, http.StatusNotImplemented, "feedback service not available")
		return
	}

	var in struct {
		Category     string         `json:"category"`
		Title        string         `json:"title"`
		Description  string         `json:"description"`
		Severity     string         `json:"severity"`
		ContactEmail string         `json:"contact_email"`
		Metadata     map[string]any `json:"metadata"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64*1024)).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	title := strings.TrimSpace(in.Title)
	if title == "" {
		writeError(w, http.StatusBadRequest, "title is required")
		return
	}
	if len(title) > 255 {
		writeError(w, http.StatusBadRequest, "title cannot exceed 255 characters")
		return
	}

	desc := strings.TrimSpace(in.Description)
	if desc == "" {
		writeError(w, http.StatusBadRequest, "description is required")
		return
	}

	cat := strings.ToLower(strings.TrimSpace(in.Category))
	switch cat {
	case feedback.CategoryBug, feedback.CategoryFeatureRequest, feedback.CategoryImprovement, feedback.CategoryGeneral:
	case "feature":
		cat = feedback.CategoryFeatureRequest
	default:
		cat = feedback.CategoryGeneral
	}

	sev := strings.ToLower(strings.TrimSpace(in.Severity))
	switch sev {
	case feedback.SeverityLow, feedback.SeverityMedium, feedback.SeverityHigh, feedback.SeverityCritical:
	default:
		sev = feedback.SeverityMedium
	}

	createIn := feedback.CreateInput{
		Category:     cat,
		Title:        title,
		Description:  desc,
		Severity:     sev,
		ContactEmail: strings.TrimSpace(in.ContactEmail),
		DeviceID:     r.Header.Get(deviceIDHeaderKey),
		Metadata:     in.Metadata,
	}

	if createIn.Metadata == nil {
		createIn.Metadata = make(map[string]any)
	}
	createIn.Metadata["ip"] = s.clientIP(r)
	createIn.Metadata["user_agent"] = r.UserAgent()

	if claims := s.extractClaims(r); claims != nil {
		createIn.UserID = &claims.UserID
		if createIn.ContactEmail == "" {
			createIn.ContactEmail = claims.Email
		}
	}

	item, err := s.feedback.Create(r.Context(), createIn)
	if err != nil {
		s.logger.Error("failed to create feedback", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to record feedback")
		return
	}

	writeJSON(w, http.StatusCreated, item)
}

func (s *Server) handleAdminListFeedback(w http.ResponseWriter, r *http.Request) {
	if s.feedback == nil {
		writeError(w, http.StatusNotImplemented, "feedback service not available")
		return
	}

	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 {
		limit = 50
	}
	offset, _ := strconv.Atoi(q.Get("offset"))
	if offset < 0 {
		offset = 0
	}

	filter := feedback.ListFilter{
		Category: q.Get("category"),
		Status:   q.Get("status"),
		Search:   q.Get("search"),
		Limit:    limit,
		Offset:   offset,
	}

	items, total, err := s.feedback.List(r.Context(), filter)
	if err != nil {
		s.logger.Error("failed to list feedback", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to query feedback")
		return
	}

	stats, _ := s.feedback.GetStats(r.Context())

	writeJSON(w, http.StatusOK, map[string]any{
		"items":  items,
		"total":  total,
		"stats":  stats,
		"limit":  limit,
		"offset": offset,
	})
}

func (s *Server) handleAdminFeedbackStats(w http.ResponseWriter, r *http.Request) {
	if s.feedback == nil {
		writeError(w, http.StatusNotImplemented, "feedback service not available")
		return
	}

	stats, err := s.feedback.GetStats(r.Context())
	if err != nil {
		s.logger.Error("failed to get feedback stats", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to query feedback stats")
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (s *Server) handleAdminUpdateFeedback(w http.ResponseWriter, r *http.Request) {
	if s.feedback == nil {
		writeError(w, http.StatusNotImplemented, "feedback service not available")
		return
	}

	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid feedback id")
		return
	}

	var in feedback.UpdateInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 64*1024)).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	updated, err := s.feedback.Update(r.Context(), id, in)
	if err != nil {
		if errors.Is(err, feedback.ErrNotFound) {
			writeError(w, http.StatusNotFound, "feedback not found")
			return
		}
		s.logger.Error("failed to update feedback", "error", err, "id", id)
		writeError(w, http.StatusInternalServerError, "failed to update feedback")
		return
	}

	writeJSON(w, http.StatusOK, updated)
}

func (s *Server) handleAdminDeleteFeedback(w http.ResponseWriter, r *http.Request) {
	if s.feedback == nil {
		writeError(w, http.StatusNotImplemented, "feedback service not available")
		return
	}

	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid feedback id")
		return
	}

	if err := s.feedback.Delete(r.Context(), id); err != nil {
		if errors.Is(err, feedback.ErrNotFound) {
			writeError(w, http.StatusNotFound, "feedback not found")
			return
		}
		s.logger.Error("failed to delete feedback", "error", err, "id", id)
		writeError(w, http.StatusInternalServerError, "failed to delete feedback")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleIngest(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	target, err := s.endpoints.GetForIngest(r.Context(), slug, system.ConfigMaxEvents)
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		s.logger.Error("failed to resolve endpoint", "error", err)
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	ep := target.Endpoint
	if ep.IsPaused {
		message := ep.MaintenanceReason
		if message == "" {
			message = "endpoint is under maintenance"
		}
		writeError(w, http.StatusServiceUnavailable, message)
		return
	}
	requestIP := s.clientIP(r)
	if !endpoint.PermitsIP(target.IPRules, requestIP) {
		writeError(w, http.StatusForbidden, "source IP is not permitted")
		return
	}
	if ep.RateLimitPerMinute != nil {
		withinLimit, err := s.endpoints.ConsumeRateLimit(r.Context(), ep.ID, *ep.RateLimitPerMinute)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to apply endpoint rate limit")
			return
		}
		if !withinLimit {
			w.Header().Set("Retry-After", "60")
			writeError(w, http.StatusTooManyRequests, "endpoint rate limit exceeded")
			return
		}
	}
	bodyLimit := s.maxBodyBytes
	if ep.MaxBodyBytes != nil && *ep.MaxBodyBytes > 0 && *ep.MaxBodyBytes < bodyLimit {
		bodyLimit = *ep.MaxBodyBytes
	}
	r.Body = http.MaxBytesReader(w, r.Body, bodyLimit)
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
		IPAddress:   requestIP,

		InspectOnlyNote: inspectOnlyNote(ep),
	})
	if err != nil {
		s.logger.Error("failed to store event", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to store event")
		return
	}
	s.logger.Info("webhook received", "event_id", ev.ID, "endpoint_id", ep.ID, "method", ev.Method, "content_length", len(raw))
	effectiveLimit := 100
	if ep.MaxStoredEvents != nil && *ep.MaxStoredEvents > 0 {
		effectiveLimit = *ep.MaxStoredEvents
	} else {
		effectiveLimit = system.ParseInt(target.DefaultMaxEvents, effectiveLimit)
	}
	if s.evictor != nil {
		s.evictor.Enqueue(ep.ID, effectiveLimit)
	}
	var bodyResponse []byte
	if ep.CustomResponseBody != "" && ep.CustomResponseBody != `{"status":"accepted"}` {
		bodyResponse = []byte(ep.CustomResponseBody)
	} else {
		bodyResponse = []byte(`{"event_id":"` + ev.ID.String() + `","status":"accepted"}`)
	}
	code := ep.CustomResponseCode
	if code <= 0 {
		code = http.StatusAccepted
	}
	if ep.ResponseMode == "wait_for_forward" && strings.TrimSpace(ep.ForwardTo) != "" {
		waiter := s.registerWaiter(ev.ID)
		sent := s.forwardEvent(ep, ev)
		if sent {
			select {
			case ack := <-waiter:
				s.unregisterWaiter(ev.ID)
				if ack.Error != "" {
					writeError(w, http.StatusBadGateway, fmt.Sprintf("bridge error: %s", ack.Error))
					return
				}
				if ack.StatusCode > 0 {
					for k, v := range ack.Headers {
						if isForwardResponseHeaderAllowed(k) {
							w.Header().Set(k, v)
						}
					}
					w.WriteHeader(ack.StatusCode)
					_, _ = w.Write([]byte(ack.Body))
					return
				}
			case <-time.After(10 * time.Second):
				s.unregisterWaiter(ev.ID)
				writeError(w, http.StatusGatewayTimeout, "timeout waiting for bridge delivery")
				return
			}
		} else {
			s.unregisterWaiter(ev.ID)
		}
	} else {
		s.forwardNewEvent(ep, ev)
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_, _ = w.Write(bodyResponse)
}

const noForwardTargetNote = "forward_to not set — event stored for inspection only"

// inspectOnlyNote returns the note to save with a new event that has nowhere to
// go. Strict-ordering endpoints return "" because an older delivery still in
// flight has to be checked first.
func inspectOnlyNote(ep endpoint.Endpoint) string {
	if ep.StrictOrdering || strings.TrimSpace(ep.ForwardTo) != "" {
		return ""
	}
	return noForwardTargetNote
}

// forwardNewEvent forwards a just-stored event, skipping the extra writes when
// it was already saved as inspect-only.
func (s *Server) forwardNewEvent(ep endpoint.Endpoint, ev event.Event) {
	if inspectOnlyNote(ep) != "" {
		s.broadcastInspectOnly(ep, ev)
		return
	}
	s.forwardEvent(ep, ev)
}

func (s *Server) broadcastInspectOnly(ep endpoint.Endpoint, ev event.Event) {
	s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
		EventID:          ev.ID,
		ForwardingStatus: event.StatusReceived,
		AttemptCount:     ev.AttemptCount,
		LastError:        strPtr(noForwardTargetNote),
	})
}

func (s *Server) forwardEvent(ep endpoint.Endpoint, ev event.Event) bool {
	return s.forwardEventWithOpts(ep, ev, false)
}

func (s *Server) forwardEventWithOpts(ep endpoint.Endpoint, ev event.Event, forceImmediate bool) bool {
	ctx := context.Background()
	if ep.StrictOrdering && !forceImmediate {
		hasOlder, err := s.events.HasOlderInFlight(ctx, ep.ID, ev.ReceivedAt)
		if err != nil {
			s.logger.Error("failed to check for older in-flight events", "error", err, "event_id", ev.ID)
		} else if hasOlder {
			s.logger.Info("delivery queued behind older event", "event_id", ev.ID, "endpoint_id", ep.ID)
			if err := s.events.MarkQueued(ctx, ev.ID, "waiting for prior delivery (strict ordering)"); err != nil {
				s.logger.Error("failed to mark queued", "error", err, "event_id", ev.ID)
			}
			s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
				EventID:          ev.ID,
				ForwardingStatus: event.StatusQueued,
				AttemptCount:     ev.AttemptCount,
			})
			return false
		}
	}
	if strings.TrimSpace(ep.ForwardTo) == "" {
		if err := s.events.MarkInspectOnly(ctx, ev.ID, noForwardTargetNote); err != nil {
			s.logger.Error("failed to mark inspect-only", "error", err, "event_id", ev.ID)
		}
		s.broadcastInspectOnly(ep, ev)
		return false
	}
	started := time.Now()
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
		RawBytes:    ev.RawBytes,
		ForwardTo:   ep.ForwardTo,
	})
	status := event.StatusForwarding
	if sent == 0 {
		if err := s.events.MarkQueued(ctx, ev.ID, "no bridge clients connected"); err != nil {
			s.logger.Error("failed to mark queued", "error", err, "event_id", ev.ID)
		}
		status = event.StatusQueued
	}
	s.logger.Info("bridge dispatch", "event_id", ev.ID, "endpoint_id", ep.ID, "target_host", diagnosticHost(ep.ForwardTo), "method", ev.Method, "sent", sent > 0, "duration_ms", time.Since(started).Milliseconds())
	s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
		EventID:          ev.ID,
		ForwardingStatus: status,
		AttemptCount:     ev.AttemptCount,
	})
	return sent > 0
}

func strPtr(v string) *string {
	return &v
}

func diagnosticHost(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return u.Hostname()
}

var diagnosticURL = regexp.MustCompile(`https?://[^\s]+`)

func diagnosticError(raw string) string {
	return diagnosticURL.ReplaceAllStringFunc(raw, func(value string) string {
		trimmed := strings.TrimRight(value, ".,;:)")
		suffix := value[len(trimmed):]
		u, err := url.Parse(trimmed)
		if err != nil {
			return "[redacted URL]" + suffix
		}
		return u.Hostname() + suffix
	})
}

func (s *Server) registerWaiter(eventID uuid.UUID) chan bridge.AckFrame {
	s.waitersMu.Lock()
	defer s.waitersMu.Unlock()
	ch := make(chan bridge.AckFrame, 1)
	s.waiters[eventID] = ch
	return ch
}

func (s *Server) unregisterWaiter(eventID uuid.UUID) {
	s.waitersMu.Lock()
	delete(s.waiters, eventID)
	s.waitersMu.Unlock()
}

func (s *Server) deliverWaiter(ack bridge.AckFrame) {
	s.waitersMu.Lock()
	ch := s.waiters[ack.EventID]
	s.waitersMu.Unlock()
	if ch == nil {
		return
	}
	select {
	case ch <- ack:
	default:
	}
}

func isForwardResponseHeaderAllowed(key string) bool {
	switch strings.ToLower(strings.TrimSpace(key)) {
	case "connection", "content-length", "transfer-encoding", "keep-alive", "upgrade", "proxy-authenticate", "proxy-authorization", "te", "trailer":
		return false
	default:
		return key != ""
	}
}

func (s *Server) handleAck(ack bridge.AckFrame, forwardTo string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	ackedEvent, err := s.events.GetByID(ctx, ack.EventID)
	if err != nil {
		s.logger.Error("failed to resolve event for acknowledgement", "error", err, "event_id", ack.EventID)
		return
	}
	ep, err := s.endpoints.GetByID(ctx, ackedEvent.EndpointID)
	if err != nil {
		s.logger.Error("failed to resolve endpoint for acknowledgement", "error", err, "event_id", ack.EventID)
		return
	}
	updated, err := s.events.RecordAck(ctx, event.AckInput{
		EventID:                ack.EventID,
		EndpointTarget:         forwardTo,
		StatusCode:             ack.StatusCode,
		Headers:                ack.Headers,
		Body:                   ack.Body,
		DurationMs:             ack.DurationMs,
		Error:                  ack.Error,
		RetryMaxAttempts:       ep.RetryMaxAttempts,
		RetryWindowHours:       ep.RetryWindowHours,
		RetryInitialDelaySecs:  ep.RetryInitialDelaySecs,
		RetryBackoffMultiplier: ep.RetryBackoffMultiplier,
	})
	if err != nil {
		s.logger.Error("failed to record ack", "error", err, "event_id", ack.EventID)
		return
	}
	s.logger.Info("delivery acknowledgement", "event_id", ack.EventID, "endpoint_id", ep.ID, "target_host", diagnosticHost(forwardTo), "status_code", ack.StatusCode, "forwarding_status", updated.ForwardingStatus, "duration_ms", ack.DurationMs, "error", diagnosticError(ack.Error))
	if updated.NextAttemptAt != nil {
		s.logger.Info("delivery retry scheduled", "event_id", ack.EventID, "endpoint_id", ep.ID, "next_attempt_at", updated.NextAttemptAt)
	}
	s.deliverWaiter(ack)
	s.hub.BroadcastUpdated(ep.Slug, bridge.UpdatedFrame{
		EventID:          updated.ID,
		ForwardingStatus: updated.ForwardingStatus,
		AttemptCount:     updated.AttemptCount,
		ForwardedAt:      updated.ForwardedAt,
		LastError:        updated.LastError,
	})
	s.triggerScheduler()
}

func (s *Server) handleBridgeConnect(slug string) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	ep, err := s.endpoints.GetBySlug(ctx, slug)
	if err != nil {
		return
	}
	s.logger.Info("bridge connected", "endpoint_id", ep.ID, "slug", ep.Slug)
	pending, err := s.events.ListPendingForEndpoint(ctx, ep.ID, event.DefaultReconnectFlushLimit)
	if err != nil {
		s.logger.Error("failed to list pending events", "error", err)
		return
	}
	for _, ev := range pending {
		s.forwardEvent(ep, ev)
	}
}

func (s *Server) handleBridgeDisconnect(slug string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ep, err := s.endpoints.GetBySlug(ctx, slug)
	if err != nil {
		return
	}
	s.logger.Info("bridge client disconnected", "endpoint_id", ep.ID, "slug", ep.Slug, "another_client_connected", s.hub.HasClients(slug))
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
	if subtle.ConstantTimeCompare([]byte(ep.SecretKey), []byte(token)) != 1 {
		writeError(w, http.StatusUnauthorized, "invalid bridge credentials")
		return
	}
	s.hub.ServeWS(w, r, ep.Slug, ep.ForwardTo)
}

func (s *Server) handleCreateEndpoint(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name               string     `json:"name"`
		Slug               string     `json:"slug"`
		ForwardTo          string     `json:"forward_to"`
		Visibility         string     `json:"visibility"`
		CustomResponseCode int        `json:"custom_response_code"`
		CustomResponseBody string     `json:"custom_response_body"`
		WorkspaceID        *uuid.UUID `json:"workspace_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		writeError(w, http.StatusBadRequest, "name required")
		return
	}
	claims := s.extractClaims(r)
	var userID *uuid.UUID
	if claims != nil {
		if s.users != nil {
			if _, err := s.users.GetByID(r.Context(), claims.UserID); err != nil {
				writeError(w, http.StatusUnauthorized, "invalid or expired session token")
				return
			}
		}
		userID = &claims.UserID
	}
	deviceID := r.Header.Get(deviceIDHeaderKey)
	vis := endpoint.VisibilityPublic
	if body.Visibility == endpoint.VisibilityPrivate {
		if userID == nil && !s.isSuperAdmin(r) {
			writeError(w, http.StatusUnauthorized, "private endpoint requires user authentication")
			return
		}
		vis = endpoint.VisibilityPrivate
	}

	var workspaceID *uuid.UUID
	if claims != nil && s.organizations != nil {
		if body.WorkspaceID != nil {
			_, role, err := s.organizations.WorkspaceBelongsToUser(r.Context(), *body.WorkspaceID, claims.UserID)
			if err != nil || (role != organization.RoleOwner && role != organization.RoleAdmin && role != organization.RoleDeveloper) {
				writeError(w, http.StatusForbidden, "forbidden")
				return
			}
			workspaceID = body.WorkspaceID
		} else {
			ws, err := s.organizations.ResolveDefaultWorkspace(r.Context(), claims.UserID)
			if err == nil {
				workspaceID = &ws
			}
		}
	}

	ep, err := s.endpoints.Create(r.Context(), endpoint.CreateInput{
		Name:               body.Name,
		Slug:               body.Slug,
		ForwardTo:          strings.TrimSpace(body.ForwardTo),
		UserID:             userID,
		DeviceID:           deviceID,
		Visibility:         vis,
		CustomResponseCode: body.CustomResponseCode,
		CustomResponseBody: body.CustomResponseBody,
		WorkspaceID:        workspaceID,
		CreatedByUserID:    userID,
	})
	if err != nil {
		s.logger.Error("failed to create endpoint", "error", err)
		writeError(w, http.StatusInternalServerError, "failed to create endpoint")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"endpoint":   s.endpointWithStats(r.Context(), ep),
		"public_url": s.publicBase + "/h/" + ep.Slug,
	})
}

func (s *Server) handleListEndpoints(w http.ResponseWriter, r *http.Request) {
	var list []endpoint.Endpoint
	var err error
	claims := s.extractClaims(r)
	deviceID := r.Header.Get(deviceIDHeaderKey)

	if wsParam := r.URL.Query().Get("workspace_id"); wsParam != "" {
		workspaceID, perr := uuid.Parse(wsParam)
		if perr != nil {
			writeError(w, http.StatusBadRequest, "invalid workspace_id")
			return
		}
		if !s.isSuperAdmin(r) {
			if claims == nil || s.organizations == nil {
				writeError(w, http.StatusForbidden, "forbidden")
				return
			}
			if _, _, werr := s.organizations.WorkspaceBelongsToUser(r.Context(), workspaceID, claims.UserID); werr != nil {
				writeError(w, http.StatusForbidden, "forbidden")
				return
			}
		}
		list, err = s.endpoints.ListByWorkspace(r.Context(), workspaceID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to list endpoints")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"endpoints": s.endpointsWithStats(r.Context(), list)})
		return
	}

	if s.isSuperAdmin(r) {
		list, err = s.endpoints.ListAll(r.Context())
	} else if claims != nil {
		if deviceID != "" {
			list, err = s.endpoints.ListByUserAndDevice(r.Context(), claims.UserID, deviceID)
		} else {
			list, err = s.endpoints.ListByUser(r.Context(), claims.UserID)
		}
	} else {
		if deviceID != "" {
			list, err = s.endpoints.ListByDevice(r.Context(), deviceID)
		} else {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list endpoints")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"endpoints": s.endpointsWithStats(r.Context(), list)})
}

func (s *Server) handleGetEndpointBySlug(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	ep, err := s.endpoints.GetBySlug(r.Context(), slug)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"endpoint":   s.endpointWithStats(r.Context(), ep),
		"public_url": s.publicBase + "/h/" + ep.Slug,
	})
}

func (s *Server) handlePatchEndpoint(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to resolve endpoint")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Name                   *string    `json:"name"`
		ForwardTo              *string    `json:"forward_to"`
		IsActive               *bool      `json:"is_active"`
		Visibility             *string    `json:"visibility"`
		CustomResponseCode     *int       `json:"custom_response_code"`
		CustomResponseBody     *string    `json:"custom_response_body"`
		IsPaused               *bool      `json:"is_paused"`
		MaintenanceReason      *string    `json:"maintenance_reason"`
		MaxBodyBytes           *int64     `json:"max_body_bytes"`
		RateLimitPerMinute     *int       `json:"rate_limit_per_minute"`
		ResponseMode           *string    `json:"response_mode"`
		RetentionHours         *int       `json:"retention_hours"`
		MaxStoredEvents        *int       `json:"max_stored_events"`
		RetryMaxAttempts       *int       `json:"retry_max_attempts"`
		RetryWindowHours       *int       `json:"retry_window_hours"`
		RetryInitialDelaySecs  *int       `json:"retry_initial_delay_seconds"`
		RetryBackoffMultiplier *float64   `json:"retry_backoff_multiplier"`
		StrictOrdering         *bool      `json:"strict_ordering"`
		DeliveryReceiverUserID *uuid.UUID `json:"delivery_receiver_user_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	updated, err := s.endpoints.Update(r.Context(), id, endpoint.UpdateInput{
		Name:                   body.Name,
		ForwardTo:              body.ForwardTo,
		IsActive:               body.IsActive,
		Visibility:             body.Visibility,
		CustomResponseCode:     body.CustomResponseCode,
		CustomResponseBody:     body.CustomResponseBody,
		IsPaused:               body.IsPaused,
		MaintenanceReason:      body.MaintenanceReason,
		MaxBodyBytes:           body.MaxBodyBytes,
		RateLimitPerMinute:     body.RateLimitPerMinute,
		ResponseMode:           body.ResponseMode,
		RetentionHours:         body.RetentionHours,
		MaxStoredEvents:        body.MaxStoredEvents,
		RetryMaxAttempts:       body.RetryMaxAttempts,
		RetryWindowHours:       body.RetryWindowHours,
		RetryInitialDelaySecs:  body.RetryInitialDelaySecs,
		RetryBackoffMultiplier: body.RetryBackoffMultiplier,
		StrictOrdering:         body.StrictOrdering,
		DeliveryReceiverUserID: body.DeliveryReceiverUserID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update endpoint")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"endpoint":   s.endpointWithStats(r.Context(), updated),
		"public_url": s.publicBase + "/h/" + updated.Slug,
	})
}

func (s *Server) handleDeleteEndpoint(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, endpoint.ErrNotFound) {
			writeError(w, http.StatusNotFound, "endpoint not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to resolve endpoint")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := s.endpoints.Delete(r.Context(), id); err != nil {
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
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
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

func (s *Server) handleListDeadLetters(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
	if limit <= 0 {
		limit = defaultEventPageSize
	}
	list, err := s.events.ListDeadLettered(r.Context(), ep.ID, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list dead-lettered events")
		return
	}
	total, err := s.events.CountDeadLettered(r.Context(), ep.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to count dead-lettered events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": list, "total": total})
}

func (s *Server) handleDiscardDeadLetters(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		EventIDs []uuid.UUID `json:"event_ids"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	n, err := s.events.DiscardDeadLettered(r.Context(), ep.ID, body.EventIDs)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to discard dead-lettered events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"discarded": n})
}

func (s *Server) handleRequeueDeadLetters(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		EventIDs []uuid.UUID `json:"event_ids"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	n, err := s.events.RequeueDeadLettered(r.Context(), ep.ID, body.EventIDs, ep.RetryWindowHours)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to requeue dead-lettered events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"requeued": n})
}

// parseSearchFilter builds an event.SearchFilter from query parameters,
// shared by single-event search and bulk replay-job creation.
func parseSearchFilter(q url.Values) (event.SearchFilter, error) {
	filter := event.SearchFilter{Status: q.Get("status"), Method: q.Get("method"), PayloadQuery: q.Get("payload"), IPAddress: q.Get("ip")}
	filter.Limit, _ = strconv.Atoi(q.Get("limit"))
	filter.Offset, _ = strconv.Atoi(q.Get("offset"))
	if raw := q.Get("event_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return event.SearchFilter{}, fmt.Errorf("invalid event_id")
		}
		filter.EventID = &id
	}
	if raw := q.Get("from"); raw != "" {
		parsed, err := time.Parse(time.RFC3339, raw)
		if err != nil {
			return event.SearchFilter{}, fmt.Errorf("invalid from timestamp")
		}
		filter.From = &parsed
	}
	if raw := q.Get("to"); raw != "" {
		parsed, err := time.Parse(time.RFC3339, raw)
		if err != nil {
			return event.SearchFilter{}, fmt.Errorf("invalid to timestamp")
		}
		filter.To = &parsed
	}
	return filter, nil
}

func (s *Server) handleCreateReplayJob(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	filter, err := parseSearchFilter(r.URL.Query())
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var requestedBy *uuid.UUID
	if claims := s.extractClaims(r); claims != nil {
		requestedBy = &claims.UserID
	}
	job, err := s.events.CreateReplayJob(r.Context(), ep.ID, requestedBy, filter)
	if err != nil {
		if errors.Is(err, event.ErrReplayCapExceeded) {
			writeError(w, http.StatusUnprocessableEntity, fmt.Sprintf("replay filter matches more than %d events; narrow the filter", event.MaxReplayJobEvents))
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to create replay job")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"job": job})
	s.triggerScheduler()
}

func (s *Server) handleListReplayJobs(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	jobs, err := s.events.ListReplayJobsForEndpoint(r.Context(), ep.ID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list replay jobs")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"jobs": jobs})
}

func (s *Server) handleGetReplayJob(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	job, err := s.events.GetReplayJob(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "replay job not found")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), job.EndpointID)
	if err != nil || !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"job": job})
}

func (s *Server) handleSearchEvents(w http.ResponseWriter, r *http.Request) {
	ep, err := s.endpoints.GetBySlug(r.Context(), r.PathValue("slug"))
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
	}
	filter, err := parseSearchFilter(r.URL.Query())
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	items, err := s.events.SearchByEndpoint(r.Context(), ep.ID, filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to search events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": items})
}

func (s *Server) handleEventTimeline(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ev, err := s.events.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "event not found")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), ev.EndpointID)
	if err != nil || !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	items, err := s.events.ListTimeline(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list event timeline")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"timeline": items})
}

func (s *Server) handleListIPRules(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	rules, err := s.endpoints.ListIPRules(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list IP rules")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"rules": rules})
}

func (s *Server) handleReplaceIPRules(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	ep, err := s.endpoints.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	var body struct {
		Rules []endpoint.IPRule `json:"rules"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := s.endpoints.ReplaceIPRules(r.Context(), id, body.Rules); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"rules": body.Rules})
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
	ep, err := s.endpoints.GetByID(r.Context(), ev.EndpointID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to resolve parent endpoint")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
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
		writeError(w, http.StatusInternalServerError, "failed to resolve parent endpoint")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := s.events.Delete(r.Context(), id); err != nil {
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
	if !s.canMutateEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if strings.TrimSpace(ep.ForwardTo) == "" {
		writeError(w, http.StatusBadRequest, "forward_to is not configured for this endpoint")
		return
	}
	s.logger.Info("manual replay requested", "event_id", ev.ID, "endpoint_id", ep.ID, "target_host", diagnosticHost(ep.ForwardTo))
	if err := s.events.AddTimeline(r.Context(), ev.ID, "replay_requested", "Manual replay requested", nil); err != nil {
		s.logger.Error("failed to record manual replay request", "event_id", ev.ID, "error", err)
	}
	if !s.hub.HasClients(ep.Slug) {
		writeError(w, http.StatusConflict, "no bridge client connected — keep WireShed dashboard tab open")
		return
	}
	sent := s.forwardEventWithOpts(ep, ev, true)
	if !sent {
		writeError(w, http.StatusConflict, "failed to dispatch to bridge client — check connection")
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"event_id": ev.ID.String(),
		"status":   "replaying",
	})
	s.triggerScheduler()
}

func (s *Server) handleTestEvent(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	ep, err := s.endpoints.GetActiveBySlug(r.Context(), slug)
	if err != nil {
		writeError(w, http.StatusNotFound, "endpoint not found")
		return
	}
	if !s.canAccessEndpoint(r, ep) {
		writeError(w, http.StatusForbidden, "forbidden")
		return
	}
	if !s.canMutateEndpoint(r, ep) {
		ep.SecretKey = ""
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

		InspectOnlyNote: inspectOnlyNote(ep),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create test event")
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]string{
		"event_id": ev.ID.String(),
		"status":   "accepted",
	})
	s.forwardNewEvent(ep, ev)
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

func (s *Server) isTrustedProxy(ipStr string) bool {
	addr, err := netip.ParseAddr(strings.TrimSpace(ipStr))
	if err != nil {
		return false
	}
	addr = addr.Unmap()
	for _, ip := range s.trustedIPs {
		if ip == addr {
			return true
		}
	}
	for _, prefix := range s.trustedPrefixes {
		if prefix.Contains(addr) {
			return true
		}
	}
	return false
}

func (s *Server) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	if s.isTrustedProxy(host) {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			client := strings.TrimSpace(parts[0])
			if client != "" {
				return client
			}
		}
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
