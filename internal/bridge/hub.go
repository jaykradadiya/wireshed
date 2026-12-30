package bridge

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/wireshed/wireshed/internal/config"
)

const (
	OutboundBufferSize = 256
	PingInterval       = 30 * time.Second
	PongWait           = 30 * time.Second
	WriteWait          = 10 * time.Second
	FrameTypeDispatch  = "event:dispatch"
	FrameTypeAck       = "event:ack"
	FrameTypeUpdated   = "event:updated"
)

type DispatchEvent struct {
	Type        string            `json:"type"`
	EventID     uuid.UUID         `json:"event_id"`
	Method      string            `json:"method"`
	Path        string            `json:"path"`
	Headers     map[string]string `json:"headers"`
	QueryParams map[string]string `json:"query_params"`
	RawBody     string            `json:"raw_body"`
	// RawBytes is sent only when the body is not valid text, so RawBody is not exact.
	RawBytes  []byte `json:"raw_body_base64,omitempty"`
	ForwardTo string `json:"forward_to"`
}

type AckFrame struct {
	Type       string            `json:"type"`
	EventID    uuid.UUID         `json:"event_id"`
	StatusCode int               `json:"status_code"`
	Headers    map[string]string `json:"headers"`
	Body       string            `json:"body"`
	DurationMs int               `json:"duration_ms"`
	Error      string            `json:"error"`
}

type UpdatedFrame struct {
	Type             string     `json:"type"`
	EventID          uuid.UUID  `json:"event_id"`
	ForwardingStatus string     `json:"forwarding_status"`
	AttemptCount     int        `json:"attempt_count"`
	ForwardedAt      *time.Time `json:"forwarded_at,omitempty"`
	LastError        *string    `json:"last_error,omitempty"`
}

type AckHandler func(ack AckFrame, forwardTo string)

type ConnectHandler func(slug string)

type Client struct {
	hub       *Hub
	conn      *websocket.Conn
	slug      string
	forwardTo string
	send      chan []byte
	mu        sync.Mutex
	closed    bool
}

func (c *Client) sendFrame(payload []byte) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return false
	}
	select {
	case c.send <- payload:
		return true
	default:
		return false
	}
}

func (c *Client) closeSend() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.closed {
		c.closed = true
		close(c.send)
	}
}

type Hub struct {
	mu           sync.RWMutex
	clients      map[string]map[*Client]struct{}
	upgrader     websocket.Upgrader
	logger       *slog.Logger
	onAck        AckHandler
	onConnect    ConnectHandler
	onDisconnect ConnectHandler
}

func NewHub(logger *slog.Logger, allowedOrigin string) *Hub {
	return &Hub{
		clients: make(map[string]map[*Client]struct{}),
		logger:  logger,
		upgrader: websocket.Upgrader{
			ReadBufferSize:  1024,
			WriteBufferSize: 1024,
			CheckOrigin: func(r *http.Request) bool {
				if allowedOrigin == "" || allowedOrigin == "*" {
					return true
				}
				origin := r.Header.Get("Origin")
				if origin == "" {
					return true
				}
				return config.OriginAllowed(allowedOrigin, origin)
			},
		},
	}
}

func (h *Hub) SetAckHandler(fn AckHandler) {
	h.onAck = fn
}

func (h *Hub) SetConnectHandler(fn ConnectHandler) {
	h.onConnect = fn
}

func (h *Hub) SetDisconnectHandler(fn ConnectHandler) {
	h.onDisconnect = fn
}

func (h *Hub) HasClients(slug string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients[slug]) > 0
}

// ConnectionCount returns the total number of connected bridge clients
// across all slugs.
func (h *Hub) ConnectionCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	n := 0
	for _, set := range h.clients {
		n += len(set)
	}
	return n
}

func (h *Hub) DispatchToSlug(slug string, ev DispatchEvent) int {
	ev.Type = FrameTypeDispatch
	payload, err := json.Marshal(ev)
	if err != nil {
		h.logger.Error("failed to marshal dispatch", "error", err)
		return 0
	}
	h.mu.RLock()
	clients := make([]*Client, 0, len(h.clients[slug]))
	for c := range h.clients[slug] {
		clients = append(clients, c)
	}
	h.mu.RUnlock()
	for _, c := range clients {
		if c.sendFrame(payload) {
			return 1
		}
		h.logger.Warn("dropping slow bridge client", "slug", c.slug)
		h.unregister(c)
	}
	return 0
}

func (h *Hub) BroadcastUpdated(slug string, frame UpdatedFrame) {
	frame.Type = FrameTypeUpdated
	payload, err := json.Marshal(frame)
	if err != nil {
		h.logger.Error("failed to marshal updated frame", "error", err)
		return
	}
	h.mu.RLock()
	clients := make([]*Client, 0, len(h.clients[slug]))
	for c := range h.clients[slug] {
		clients = append(clients, c)
	}
	h.mu.RUnlock()
	for _, c := range clients {
		if !c.sendFrame(payload) {
			h.unregister(c)
		}
	}
}

func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request, slug, forwardTo string) {
	conn, err := h.upgrader.Upgrade(w, r, nil)
	if err != nil {
		h.logger.Error("failed to upgrade websocket", "error", err)
		return
	}
	client := &Client{
		hub:       h,
		conn:      conn,
		slug:      slug,
		forwardTo: forwardTo,
		send:      make(chan []byte, OutboundBufferSize),
	}
	h.register(client)
	if h.onConnect != nil {
		go h.onConnect(slug)
	}
	go client.writePump()
	client.readPump()
}

func (h *Hub) CloseAll() {
	h.mu.Lock()
	clients := make([]*Client, 0)
	for _, set := range h.clients {
		for c := range set {
			clients = append(clients, c)
		}
	}
	h.clients = make(map[string]map[*Client]struct{})
	h.mu.Unlock()
	for _, c := range clients {
		c.closeSend()
		_ = c.conn.Close()
	}
}

func (h *Hub) register(c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.clients[c.slug] == nil {
		h.clients[c.slug] = make(map[*Client]struct{})
	}
	h.clients[c.slug][c] = struct{}{}
}

func (h *Hub) unregister(c *Client) {
	removed := false
	h.mu.Lock()
	if set, ok := h.clients[c.slug]; ok {
		_, removed = set[c]
		delete(set, c)
		if len(set) == 0 {
			delete(h.clients, c.slug)
		}
	}
	h.mu.Unlock()
	c.closeSend()
	_ = c.conn.Close()
	if removed && h.onDisconnect != nil {
		h.onDisconnect(c.slug)
	}
}

func (c *Client) readPump() {
	defer c.hub.unregister(c)
	c.conn.SetReadLimit(1 << 20)
	_ = c.conn.SetReadDeadline(time.Now().Add(PingInterval + PongWait))
	// Do not extend read deadline on raw RFC 6455 Pong control frames because
	// edge reverse proxies (Cloudflare/Render) synthesize Pongs at the edge even when
	// the browser client is asleep or dead. Only real application-level frames
	// (client:ping or event:ack) read in ReadMessage() extend the deadline.
	c.conn.SetPongHandler(func(string) error {
		return nil
	})
	for {
		_, data, err := c.conn.ReadMessage()
		if err != nil {
			return
		}
		_ = c.conn.SetReadDeadline(time.Now().Add(PingInterval + PongWait))
		var rawFrame struct {
			Type string `json:"type"`
		}
		if err := json.Unmarshal(data, &rawFrame); err != nil {
			continue
		}
		if rawFrame.Type == "client:ping" {
			pong, _ := json.Marshal(map[string]string{"type": "server:pong"})
			c.sendFrame(pong)
			continue
		}
		if rawFrame.Type != FrameTypeAck {
			continue
		}
		var ack AckFrame
		if err := json.Unmarshal(data, &ack); err != nil {
			continue
		}
		if c.hub.onAck != nil {
			c.hub.onAck(ack, c.forwardTo)
		}
	}
}

func (c *Client) writePump() {
	ticker := time.NewTicker(PingInterval)
	defer func() {
		ticker.Stop()
		_ = c.conn.Close()
	}()
	for {
		select {
		case msg, ok := <-c.send:
			_ = c.conn.SetWriteDeadline(time.Now().Add(WriteWait))
			if !ok {
				_ = c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(WriteWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
