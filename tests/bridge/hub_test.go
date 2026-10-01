package bridge_test

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"

	"github.com/wireshed/wireshed/internal/bridge"
)

func TestDispatchToSlugWithNoClients(t *testing.T) {
	hub := bridge.NewHub(slog.New(slog.NewTextHandler(io.Discard, nil)), "http://localhost:5173")
	sent := hub.DispatchToSlug("missing", bridge.DispatchEvent{
		EventID:   uuid.New(),
		Method:    "POST",
		Path:      "/h/missing",
		RawBody:   `{"a":1}`,
		ForwardTo: "http://localhost:9/hook",
	})
	if sent != 0 {
		t.Fatalf("want 0 sent, got %d", sent)
	}
	if hub.HasClients("missing") {
		t.Fatal("expected no clients")
	}
}

func TestServeWSDispatchAndAck(t *testing.T) {
	hub := bridge.NewHub(slog.New(slog.NewTextHandler(io.Discard, nil)), "")
	acked := make(chan bridge.AckFrame, 1)
	connected := make(chan string, 1)
	hub.SetAckHandler(func(ack bridge.AckFrame, forwardTo string) {
		if forwardTo != "http://localhost:9/hook" {
			t.Errorf("unexpected forwardTo %q", forwardTo)
		}
		acked <- ack
	})
	hub.SetConnectHandler(func(slug string) {
		connected <- slug
	})

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hub.ServeWS(w, r, "demo", "http://localhost:9/hook")
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http")
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	defer conn.Close()

	select {
	case slug := <-connected:
		if slug != "demo" {
			t.Fatalf("want demo connect, got %s", slug)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timeout waiting for connect handler")
	}

	eventID := uuid.New()
	sent := hub.DispatchToSlug("demo", bridge.DispatchEvent{
		EventID:   eventID,
		Method:    "POST",
		Path:      "/h/demo",
		RawBody:   `{"raw":true}`,
		ForwardTo: "http://localhost:9/hook",
		Headers:   map[string]string{"x-test": "1"},
	})
	if sent != 1 {
		t.Fatalf("want 1 dispatch, got %d", sent)
	}

	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, payload, err := conn.ReadMessage()
	if err != nil {
		t.Fatalf("read dispatch: %v", err)
	}
	if !strings.Contains(string(payload), `"type":"event:dispatch"`) {
		t.Fatalf("unexpected frame: %s", payload)
	}
	if !strings.Contains(string(payload), `"raw_body":"{\"raw\":true}"`) {
		t.Fatalf("raw body missing from dispatch: %s", payload)
	}

	ackPayload := []byte(`{"type":"event:ack","event_id":"` + eventID.String() + `","status_code":200,"headers":{},"body":"ok","duration_ms":5}`)
	if err := conn.WriteMessage(websocket.TextMessage, ackPayload); err != nil {
		t.Fatalf("write ack: %v", err)
	}

	select {
	case ack := <-acked:
		if ack.EventID != eventID || ack.StatusCode != 200 {
			t.Fatalf("unexpected ack: %+v", ack)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timeout waiting for ack handler")
	}

	hub.BroadcastUpdated("demo", bridge.UpdatedFrame{
		EventID:          eventID,
		ForwardingStatus: "FORWARDED",
		AttemptCount:     1,
	})
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, updated, err := conn.ReadMessage()
	if err != nil {
		t.Fatalf("read updated: %v", err)
	}
	if !strings.Contains(string(updated), `"type":"event:updated"`) {
		t.Fatalf("unexpected updated frame: %s", updated)
	}
}
