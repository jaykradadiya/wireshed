package api_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/wireshed/wireshed/internal/organization"
)

func signupAndToken(t *testing.T, env *testEnv, email string) string {
	t.Helper()
	res := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"`+email+`","password":"secret123"}`), map[string]string{
		"Content-Type": "application/json",
	})
	defer res.Body.Close()
	if res.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(res.Body)
		t.Fatalf("signup status=%d body=%s", res.StatusCode, string(body))
	}
	var out struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatalf("decode signup: %v", err)
	}
	return out.Token
}

func TestWorkspaceMembersAPI(t *testing.T) {
	env := newTestEnv(t)
	ownerToken := signupAndToken(t, env, "owner-ws@example.com")
	res := env.authReq(t, ownerToken, http.MethodGet, "/v1/organizations", nil)
	defer res.Body.Close()
	var orgs struct {
		Organizations []struct {
			ID string `json:"id"`
		} `json:"organizations"`
	}
	if err := json.NewDecoder(res.Body).Decode(&orgs); err != nil {
		t.Fatalf("decode orgs: %v", err)
	}
	orgID := orgs.Organizations[0].ID

	res = env.authReq(t, ownerToken, http.MethodGet, "/v1/organizations/"+orgID+"/workspaces", nil)
	defer res.Body.Close()
	var workspaces struct {
		Workspaces []struct {
			ID string `json:"id"`
		} `json:"workspaces"`
	}
	if err := json.NewDecoder(res.Body).Decode(&workspaces); err != nil {
		t.Fatalf("decode workspaces: %v", err)
	}
	workspaceID := workspaces.Workspaces[0].ID

	res = env.authReq(t, ownerToken, http.MethodGet, "/v1/workspaces/"+workspaceID+"/members", nil)
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("list members status=%d", res.StatusCode)
	}
	var members struct {
		Members []struct {
			UserID string `json:"user_id"`
			Email  string `json:"email"`
			Role   string `json:"role"`
		} `json:"members"`
	}
	if err := json.NewDecoder(res.Body).Decode(&members); err != nil {
		t.Fatalf("decode members: %v", err)
	}
	if len(members.Members) != 1 || members.Members[0].Role != organization.RoleAdmin {
		t.Fatalf("expected seeded owner as workspace admin, got %+v", members.Members)
	}

	devToken := signupAndToken(t, env, "dev-ws@example.com")
	res = env.authReq(t, ownerToken, http.MethodPost, "/v1/organizations/"+orgID+"/invitations", strings.NewReader(`{"role":"developer","email":"dev-ws@example.com"}`))
	defer res.Body.Close()
	var invite struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(res.Body).Decode(&invite); err != nil {
		t.Fatalf("decode invite: %v", err)
	}
	res = env.authReq(t, devToken, http.MethodPost, "/v1/invitations/accept", strings.NewReader(`{"token":"`+invite.Token+`"}`))
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("accept invite status=%d", res.StatusCode)
	}

	res = env.authReq(t, ownerToken, http.MethodGet, "/v1/workspaces/"+workspaceID+"/members", nil)
	defer res.Body.Close()
	if err := json.NewDecoder(res.Body).Decode(&members); err != nil {
		t.Fatalf("decode members after invite: %v", err)
	}
	if len(members.Members) != 2 {
		t.Fatalf("expected 2 workspace members after invite, got %d", len(members.Members))
	}

	var devMemberID string
	for _, m := range members.Members {
		if m.Email == "dev-ws@example.com" {
			devMemberID = m.UserID
			break
		}
	}
	if devMemberID == "" {
		t.Fatal("developer workspace member not found")
	}

	res = env.authReq(t, devToken, http.MethodPatch, "/v1/workspaces/"+workspaceID+"/members/"+devMemberID, strings.NewReader(`{"role":"viewer"}`))
	res.Body.Close()
	if res.StatusCode != http.StatusForbidden {
		t.Fatalf("developer should not manage members, status=%d", res.StatusCode)
	}

	res = env.authReq(t, ownerToken, http.MethodPatch, "/v1/workspaces/"+workspaceID+"/members/"+devMemberID, strings.NewReader(`{"role":"viewer"}`))
	res.Body.Close()
	if res.StatusCode != http.StatusNoContent {
		t.Fatalf("owner should change member role, status=%d", res.StatusCode)
	}
}
