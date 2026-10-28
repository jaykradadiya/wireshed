package api

import "testing"

func TestDiagnosticTargetRedactsCredentialsAndQuery(t *testing.T) {
	if got := diagnosticHost("https://user:secret@localhost:8443/hook?token=private"); got != "localhost" {
		t.Fatalf("diagnosticHost() = %q", got)
	}
	got := diagnosticError("request failed at https://user:secret@example.test/path?token=private")
	if got != "request failed at example.test" {
		t.Fatalf("diagnosticError() = %q", got)
	}
}
