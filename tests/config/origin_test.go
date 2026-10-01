package config_test

import (
	"testing"

	"github.com/wireshed/wireshed/internal/config"
)

func TestNormalizeOrigin(t *testing.T) {
	got := config.NormalizeOrigin(" https://wireshed.jayradadiya.workers.dev/ ")
	if got != "https://wireshed.jayradadiya.workers.dev" {
		t.Fatalf("got %q", got)
	}
}

func TestOriginAllowed(t *testing.T) {
	allowed := "http://localhost:5173, https://wireshed.jayradadiya.workers.dev/"
	cases := []struct {
		origin string
		ok     bool
	}{
		{"http://localhost:5173", true},
		{"https://wireshed.jayradadiya.workers.dev", true},
		{"https://wireshed.jayradadiya.workers.dev/", true},
		{"https://evil.example", false},
		{"", false},
	}
	for _, tc := range cases {
		if got := config.OriginAllowed(allowed, tc.origin); got != tc.ok {
			t.Fatalf("origin %q: got %v want %v", tc.origin, got, tc.ok)
		}
	}
	if !config.OriginAllowed("*", "https://anywhere.example") {
		t.Fatal("wildcard should allow")
	}
}
