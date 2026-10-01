package api_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/auth"
)

func TestAuthAndAdminFlow(t *testing.T) {
	env := newTestEnv(t)

	signupBody := `{"email":"owner@wireshed.dev","password":"securepassword123"}`
	res := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(signupBody), map[string]string{
		"Content-Type": "application/json",
	})
	if res.StatusCode != http.StatusCreated {
		b, _ := io.ReadAll(res.Body)
		t.Fatalf("signup failed: %d %s", res.StatusCode, string(b))
	}
	var signupData struct {
		User  auth.User `json:"user"`
		Token string    `json:"token"`
	}
	_ = json.NewDecoder(res.Body).Decode(&signupData)
	ownerToken := signupData.Token
	if ownerToken == "" || signupData.User.Role != auth.RoleSuperAdmin {
		t.Fatalf("expected non-empty owner token and super_admin role, got %+v", signupData.User)
	}

	res = env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"user2@wireshed.dev","password":"securepassword123","role":"super_admin"}`), map[string]string{
		"Content-Type": "application/json",
	})
	if res.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for second super admin signup, got %d", res.StatusCode)
	}

	user2Signup := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"user2@wireshed.dev","password":"securepassword123"}`), map[string]string{
		"Content-Type": "application/json",
	})
	if user2Signup.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created for normal user2 signup, got %d", user2Signup.StatusCode)
	}
	var u2Data struct {
		User  auth.User `json:"user"`
		Token string    `json:"token"`
	}
	_ = json.NewDecoder(user2Signup.Body).Decode(&u2Data)
	if u2Data.User.Role != auth.RoleUser {
		t.Fatalf("expected user2 to have user role, got %s", u2Data.User.Role)
	}

	u2AdminCheck := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/admin/metrics", nil)
	if u2AdminCheck.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for regular user accessing admin metrics, got %d", u2AdminCheck.StatusCode)
	}

	res = env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(signupBody), map[string]string{
		"Content-Type": "application/json",
	})
	if res.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 Conflict for duplicate email, got %d", res.StatusCode)
	}

	loginBody := `{"email":"owner@wireshed.dev","password":"securepassword123"}`
	res = env.publicReq(t, http.MethodPost, "/v1/auth/login", strings.NewReader(loginBody), map[string]string{
		"Content-Type": "application/json",
	})
	if res.StatusCode != http.StatusOK {
		t.Fatalf("login failed: %d", res.StatusCode)
	}

	meRes := env.authReq(t, ownerToken, http.MethodGet, "/v1/auth/me", nil)
	if meRes.StatusCode != http.StatusOK {
		t.Fatalf("get me failed: %d", meRes.StatusCode)
	}

	privEpBody := `{"name":"Private Vault","slug":"private-vault","visibility":"private","custom_response_code":200,"custom_response_body":"{\"status\":\"received_vault\"}"}`
	epRes := env.authReq(t, ownerToken, http.MethodPost, "/v1/endpoints", strings.NewReader(privEpBody))
	if epRes.StatusCode != http.StatusCreated {
		b, _ := io.ReadAll(epRes.Body)
		t.Fatalf("failed to create private endpoint: %d %s", epRes.StatusCode, string(b))
	}

	ingestRes := env.publicReq(t, http.MethodPost, "/h/private-vault", strings.NewReader(`{"secret":"data"}`), map[string]string{
		"Content-Type": "application/json",
	})
	if ingestRes.StatusCode != http.StatusOK {
		t.Fatalf("expected custom response code 200, got %d", ingestRes.StatusCode)
	}
	ingestBody, _ := io.ReadAll(ingestRes.Body)
	if !strings.Contains(string(ingestBody), "received_vault") {
		t.Fatalf("expected custom body with received_vault, got %s", string(ingestBody))
	}

	anonEventsRes := env.publicReq(t, http.MethodGet, "/v1/endpoints/private-vault/events", nil, nil)
	if anonEventsRes.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for anonymous viewer on private endpoint, got %d", anonEventsRes.StatusCode)
	}

	ownerEventsRes := env.authReq(t, ownerToken, http.MethodGet, "/v1/endpoints/private-vault/events", nil)
	if ownerEventsRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for owner, got %d", ownerEventsRes.StatusCode)
	}

	adminEventsRes := env.adminReq(t, http.MethodGet, "/v1/endpoints/private-vault/events", nil)
	if adminEventsRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for super admin on private endpoint, got %d", adminEventsRes.StatusCode)
	}

	metricsRes := env.adminReq(t, http.MethodGet, "/v1/admin/metrics", nil)
	if metricsRes.StatusCode != http.StatusOK {
		t.Fatalf("admin metrics failed: %d", metricsRes.StatusCode)
	}

	cfgRes := env.adminReq(t, http.MethodGet, "/v1/admin/config", nil)
	if cfgRes.StatusCode != http.StatusOK {
		t.Fatalf("admin get config failed: %d", cfgRes.StatusCode)
	}

	patchCfgRes := env.adminReq(t, http.MethodPatch, "/v1/admin/config", strings.NewReader(`{"retention_hours":48,"max_db_size_mb":350}`))
	if patchCfgRes.StatusCode != http.StatusOK {
		t.Fatalf("admin patch config failed: %d", patchCfgRes.StatusCode)
	}

	impRes := env.adminReq(t, http.MethodPost, "/v1/admin/users/"+signupData.User.ID.String()+"/impersonate", nil)
	if impRes.StatusCode != http.StatusOK {
		t.Fatalf("impersonation failed: %d", impRes.StatusCode)
	}
	var impData struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(impRes.Body).Decode(&impData)

	impEventsRes := env.authReq(t, impData.Token, http.MethodGet, "/v1/endpoints/private-vault/events", nil)
	if impEventsRes.StatusCode != http.StatusOK {
		t.Fatalf("impersonated user failed to view private events: %d", impEventsRes.StatusCode)
	}

	devID := "dev_browser_999"
	anonCreate := env.publicReq(t, http.MethodPost, "/v1/endpoints", strings.NewReader(`{"name":"Anon Hook","slug":"anon-hook"}`), map[string]string{
		"Content-Type": "application/json",
		"X-Device-ID":  devID,
	})
	if anonCreate.StatusCode != http.StatusCreated {
		t.Fatalf("failed to create anon endpoint: %d", anonCreate.StatusCode)
	}

	claimRes := env.authReq(t, ownerToken, http.MethodPost, "/v1/endpoints/claim", nil)
	claimReqWithDevice := env.publicReq(t, http.MethodPost, "/v1/endpoints/claim", nil, map[string]string{
		"Authorization": "Bearer " + ownerToken,
		"X-Device-ID":   devID,
	})
	if claimReqWithDevice.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(claimRes.Body)
		t.Fatalf("claiming endpoint failed: %d %s", claimReqWithDevice.StatusCode, string(b))
	}
}

func TestUnauthorizedAdminRoutes(t *testing.T) {
	env := newTestEnv(t)

	res := env.publicReq(t, http.MethodGet, "/v1/admin/metrics", nil, nil)
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for public access to metrics, got %d", res.StatusCode)
	}

	res = env.publicReq(t, http.MethodGet, "/v1/admin/users", nil, nil)
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for public access to users, got %d", res.StatusCode)
	}

	res = env.publicReq(t, http.MethodPost, "/v1/admin/users/"+uuid.New().String()+"/impersonate", nil, nil)
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for public impersonate, got %d", res.StatusCode)
	}
}

func TestCrossUserIsolationAndSlugHierarchy(t *testing.T) {
	env := newTestEnv(t)

	adminSignup := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"admin@wireshed.dev","password":"password123"}`), map[string]string{"Content-Type": "application/json"})
	if adminSignup.StatusCode != http.StatusCreated {
		t.Fatalf("admin signup failed: %d", adminSignup.StatusCode)
	}
	var adminData struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(adminSignup.Body).Decode(&adminData)

	u1Signup := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"user1@wireshed.dev","password":"password123"}`), map[string]string{"Content-Type": "application/json"})
	if u1Signup.StatusCode != http.StatusCreated {
		t.Fatalf("u1 signup failed: %d", u1Signup.StatusCode)
	}
	var u1Data struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(u1Signup.Body).Decode(&u1Data)

	u2Signup := env.publicReq(t, http.MethodPost, "/v1/auth/signup", strings.NewReader(`{"email":"user2@wireshed.dev","password":"password123"}`), map[string]string{"Content-Type": "application/json"})
	if u2Signup.StatusCode != http.StatusCreated {
		t.Fatalf("u2 signup failed: %d", u2Signup.StatusCode)
	}
	var u2Data struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(u2Signup.Body).Decode(&u2Data)

	u1PrivRes := env.authReq(t, u1Data.Token, http.MethodPost, "/v1/endpoints", strings.NewReader(`{"name":"U1 Priv","visibility":"private"}`))
	if u1PrivRes.StatusCode != http.StatusCreated {
		t.Fatalf("failed to create u1 priv endpoint: %d", u1PrivRes.StatusCode)
	}
	var u1Priv struct {
		Endpoint struct {
			ID   uuid.UUID `json:"id"`
			Slug string    `json:"slug"`
		} `json:"endpoint"`
	}
	_ = json.NewDecoder(u1PrivRes.Body).Decode(&u1Priv)
	if !strings.HasPrefix(u1Priv.Endpoint.Slug, "e_") || len(u1Priv.Endpoint.Slug) != 45 {
		t.Fatalf("expected 45-char slug for u1 priv, got %s", u1Priv.Endpoint.Slug)
	}

	u1PubRes := env.authReq(t, u1Data.Token, http.MethodPost, "/v1/endpoints", strings.NewReader(`{"name":"U1 Pub","visibility":"public"}`))
	if u1PubRes.StatusCode != http.StatusCreated {
		t.Fatalf("failed to create u1 pub endpoint: %d", u1PubRes.StatusCode)
	}
	var u1Pub struct {
		Endpoint struct {
			ID   uuid.UUID `json:"id"`
			Slug string    `json:"slug"`
		} `json:"endpoint"`
	}
	_ = json.NewDecoder(u1PubRes.Body).Decode(&u1Pub)
	if !strings.HasPrefix(u1Pub.Endpoint.Slug, "e_") || len(u1Pub.Endpoint.Slug) != 45 {
		t.Fatalf("expected 45-char slug for u1 pub, got %s", u1Pub.Endpoint.Slug)
	}

	u2PrivRes := env.authReq(t, u2Data.Token, http.MethodPost, "/v1/endpoints", strings.NewReader(`{"name":"U2 Priv","visibility":"private"}`))
	if u2PrivRes.StatusCode != http.StatusCreated {
		t.Fatalf("failed to create u2 priv endpoint: %d", u2PrivRes.StatusCode)
	}
	var u2Priv struct {
		Endpoint struct {
			ID   uuid.UUID `json:"id"`
			Slug string    `json:"slug"`
		} `json:"endpoint"`
	}
	_ = json.NewDecoder(u2PrivRes.Body).Decode(&u2Priv)

	guestDevID := "dev_guest_device_777"
	guestRes := env.publicReq(t, http.MethodPost, "/v1/endpoints", strings.NewReader(`{"name":"Guest Pub","visibility":"public"}`), map[string]string{
		"Content-Type": "application/json",
		"X-Device-ID":  guestDevID,
	})
	if guestRes.StatusCode != http.StatusCreated {
		t.Fatalf("failed to create guest pub endpoint: %d", guestRes.StatusCode)
	}

	u2ListRes := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/endpoints", nil)
	if u2ListRes.StatusCode != http.StatusOK {
		t.Fatalf("u2 list failed: %d", u2ListRes.StatusCode)
	}
	var u2List struct {
		Endpoints []struct {
			ID   uuid.UUID `json:"id"`
			Slug string    `json:"slug"`
		} `json:"endpoints"`
	}
	_ = json.NewDecoder(u2ListRes.Body).Decode(&u2List)
	if len(u2List.Endpoints) != 1 || u2List.Endpoints[0].ID != u2Priv.Endpoint.ID {
		t.Fatalf("expected u2 to only see their 1 endpoint, got %d", len(u2List.Endpoints))
	}

	guestListRes := env.publicReq(t, http.MethodGet, "/v1/endpoints", nil, map[string]string{
		"X-Device-ID": guestDevID,
	})
	if guestListRes.StatusCode != http.StatusOK {
		t.Fatalf("guest list failed: %d", guestListRes.StatusCode)
	}
	var guestList struct {
		Endpoints []struct {
			ID uuid.UUID `json:"id"`
		} `json:"endpoints"`
	}
	_ = json.NewDecoder(guestListRes.Body).Decode(&guestList)
	if len(guestList.Endpoints) != 1 {
		t.Fatalf("expected guest to only see their 1 endpoint, got %d", len(guestList.Endpoints))
	}

	adminListRes := env.authReq(t, adminData.Token, http.MethodGet, "/v1/endpoints", nil)
	if adminListRes.StatusCode != http.StatusOK {
		t.Fatalf("admin list failed: %d", adminListRes.StatusCode)
	}
	var adminList struct {
		Endpoints []struct {
			ID uuid.UUID `json:"id"`
		} `json:"endpoints"`
	}
	_ = json.NewDecoder(adminListRes.Body).Decode(&adminList)
	if len(adminList.Endpoints) != 4 {
		t.Fatalf("expected admin to see all 4 endpoints, got %d", len(adminList.Endpoints))
	}

	u2GetPriv := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/endpoints/"+u1Priv.Endpoint.Slug, nil)
	if u2GetPriv.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for u2 accessing u1 private webhook, got %d", u2GetPriv.StatusCode)
	}
	u2GetPrivEvents := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/endpoints/"+u1Priv.Endpoint.Slug+"/events", nil)
	if u2GetPrivEvents.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for u2 accessing u1 private events, got %d", u2GetPrivEvents.StatusCode)
	}

	guestGetPriv := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+u1Priv.Endpoint.Slug, nil, nil)
	if guestGetPriv.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for guest accessing u1 private webhook, got %d", guestGetPriv.StatusCode)
	}
	guestGetPrivEvents := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+u1Priv.Endpoint.Slug+"/events", nil, nil)
	if guestGetPrivEvents.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for guest accessing u1 private events, got %d", guestGetPrivEvents.StatusCode)
	}

	u2GetPub := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/endpoints/"+u1Pub.Endpoint.Slug, nil)
	if u2GetPub.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for u2 viewing u1 public webhook, got %d", u2GetPub.StatusCode)
	}
	u2GetPubEvents := env.authReq(t, u2Data.Token, http.MethodGet, "/v1/endpoints/"+u1Pub.Endpoint.Slug+"/events", nil)
	if u2GetPubEvents.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for u2 viewing u1 public events, got %d", u2GetPubEvents.StatusCode)
	}

	guestGetPub := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+u1Pub.Endpoint.Slug, nil, nil)
	if guestGetPub.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for guest viewing u1 public webhook, got %d", guestGetPub.StatusCode)
	}
	guestGetPubEvents := env.publicReq(t, http.MethodGet, "/v1/endpoints/"+u1Pub.Endpoint.Slug+"/events", nil, nil)
	if guestGetPubEvents.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for guest viewing u1 public events, got %d", guestGetPubEvents.StatusCode)
	}

	u2PatchPub := env.authReq(t, u2Data.Token, http.MethodPatch, "/v1/endpoints/"+u1Pub.Endpoint.ID.String(), strings.NewReader(`{"name":"Hacked"}`))
	if u2PatchPub.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for cross user patching public webhook, got %d", u2PatchPub.StatusCode)
	}

	u2DeletePub := env.authReq(t, u2Data.Token, http.MethodDelete, "/v1/endpoints/"+u1Pub.Endpoint.ID.String(), nil)
	if u2DeletePub.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for cross user deleting public webhook, got %d", u2DeletePub.StatusCode)
	}

	guestDeletePub := env.publicReq(t, http.MethodDelete, "/v1/endpoints/"+u1Pub.Endpoint.ID.String(), nil, nil)
	if guestDeletePub.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for guest deleting public webhook, got %d", guestDeletePub.StatusCode)
	}

	u1PatchPub := env.authReq(t, u1Data.Token, http.MethodPatch, "/v1/endpoints/"+u1Pub.Endpoint.ID.String(), strings.NewReader(`{"name":"U1 Renamed"}`))
	if u1PatchPub.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for owner patching public webhook, got %d", u1PatchPub.StatusCode)
	}

	u1DeletePub := env.authReq(t, u1Data.Token, http.MethodDelete, "/v1/endpoints/"+u1Pub.Endpoint.ID.String(), nil)
	if u1DeletePub.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 No Content for owner deleting public webhook, got %d", u1DeletePub.StatusCode)
	}
}
