package organization_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/organization"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestProvisionPersonalCreatesOrgWorkspaceEnvironment(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	userID := testutil.SeedUser(t, pool)
	org, ws, env, err := store.ProvisionPersonal(ctx, userID, "alice@example.com")
	if err != nil {
		t.Fatalf("provision personal: %v", err)
	}
	if org.Name != "alice@example.com's Organization" {
		t.Fatalf("unexpected org name: %s", org.Name)
	}
	if ws.Name != "Default" || ws.OrganizationID != org.ID {
		t.Fatalf("unexpected workspace: %+v", ws)
	}
	if env.Name != "Development" || env.WorkspaceID != ws.ID {
		t.Fatalf("unexpected environment: %+v", env)
	}

	role, err := store.RoleForUser(ctx, org.ID, userID)
	if err != nil {
		t.Fatalf("role for user: %v", err)
	}
	if role != organization.RoleOwner {
		t.Fatalf("want owner role, got %s", role)
	}

	orgs, err := store.ListForUser(ctx, userID)
	if err != nil {
		t.Fatalf("list for user: %v", err)
	}
	if len(orgs) != 1 || orgs[0].ID != org.ID {
		t.Fatalf("unexpected orgs: %+v", orgs)
	}
}

func TestWorkspaceCRUD(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	orgID, firstWorkspaceID, _ := testutil.SeedWorkspace(t, pool)

	ws, err := store.CreateWorkspace(ctx, orgID, "Staging")
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	if ws.Name != "Staging" {
		t.Fatalf("unexpected workspace name: %s", ws.Name)
	}

	envs, err := store.ListEnvironments(ctx, ws.ID)
	if err != nil {
		t.Fatalf("list environments: %v", err)
	}
	if len(envs) != 1 || envs[0].Name != "Development" {
		t.Fatalf("expected a default Development environment, got %+v", envs)
	}

	if _, err := store.CreateWorkspace(ctx, orgID, "Staging"); err != organization.ErrDuplicateName {
		t.Fatalf("want ErrDuplicateName, got %v", err)
	}

	hours := 48
	updated, err := store.UpdateWorkspace(ctx, ws.ID, organization.UpdateWorkspaceInput{RetentionHours: &hours})
	if err != nil {
		t.Fatalf("update workspace: %v", err)
	}
	if updated.RetentionHours == nil || *updated.RetentionHours != 48 {
		t.Fatalf("expected retention_hours=48, got %+v", updated.RetentionHours)
	}

	list, err := store.ListWorkspaces(ctx, orgID)
	if err != nil {
		t.Fatalf("list workspaces: %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("expected 2 workspaces, got %d", len(list))
	}

	if err := store.DeleteWorkspace(ctx, firstWorkspaceID); err != nil {
		t.Fatalf("delete first workspace: %v", err)
	}
	if err := store.DeleteWorkspace(ctx, ws.ID); err == nil {
		t.Fatal("expected error deleting the organization's last workspace")
	}
}

func TestWorkspaceDeleteRefusesWhenEndpointsExist(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	orgID, _, _ := testutil.SeedWorkspace(t, pool)
	ws, err := store.CreateWorkspace(ctx, orgID, "HasEndpoints")
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO webhook_endpoints (id, name, slug, secret_key, workspace_id)
		VALUES ($1, 'x', $2, 's', $3)
	`, uuid.New(), "slug-"+uuid.NewString(), ws.ID); err != nil {
		t.Fatalf("seed endpoint: %v", err)
	}
	if err := store.DeleteWorkspace(ctx, ws.ID); err != organization.ErrWorkspaceNotEmpty {
		t.Fatalf("want ErrWorkspaceNotEmpty, got %v", err)
	}
}

func TestEnvironmentCRUD(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	_, ws1, _ := testutil.SeedWorkspace(t, pool)
	orgID2, ws2, _ := testutil.SeedWorkspace(t, pool)
	_ = orgID2

	env, err := store.CreateEnvironment(ctx, ws1, "Staging")
	if err != nil {
		t.Fatalf("create environment: %v", err)
	}
	if env.Name != "Staging" {
		t.Fatalf("unexpected env name: %s", env.Name)
	}

	// Same name in a different workspace must be allowed.
	if _, err := store.CreateEnvironment(ctx, ws2, "Staging"); err != nil {
		t.Fatalf("expected same env name allowed in a different workspace: %v", err)
	}

	if _, err := store.CreateEnvironment(ctx, ws1, "Staging"); err != organization.ErrDuplicateName {
		t.Fatalf("want ErrDuplicateName within the same workspace, got %v", err)
	}

	gotWorkspace, err := store.WorkspaceIDForEnvironment(ctx, env.ID)
	if err != nil || gotWorkspace != ws1 {
		t.Fatalf("workspace id for environment: %v %v", gotWorkspace, err)
	}

	belongs, err := store.EnvironmentBelongsToWorkspace(ctx, env.ID, ws1)
	if err != nil || !belongs {
		t.Fatalf("expected environment to belong to workspace: %v %v", belongs, err)
	}

	envs, _ := store.ListEnvironments(ctx, ws1)
	var devEnvID uuid.UUID
	for _, e := range envs {
		if e.Name == "Development" {
			devEnvID = e.ID
		}
	}
	if err := store.DeleteEnvironment(ctx, devEnvID); err != nil {
		t.Fatalf("delete Development env: %v", err)
	}
	if err := store.DeleteEnvironment(ctx, env.ID); err == nil {
		t.Fatal("expected error deleting the workspace's last environment")
	}
}

func TestResolveDefaultScope(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	userID := testutil.SeedUser(t, pool)
	if _, _, err := store.ResolveDefaultScope(ctx, userID); err != organization.ErrNoDefaultScope {
		t.Fatalf("want ErrNoDefaultScope for user with no org, got %v", err)
	}

	_, ws, env, err := store.ProvisionPersonal(ctx, userID, "bob@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	gotWs, gotEnv, err := store.ResolveDefaultScope(ctx, userID)
	if err != nil {
		t.Fatalf("resolve default scope: %v", err)
	}
	if gotWs != ws.ID || gotEnv != env.ID {
		t.Fatalf("expected default scope %s/%s, got %s/%s", ws.ID, env.ID, gotWs, gotEnv)
	}
}

func TestAPITokenLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	_, ws, _ := testutil.SeedWorkspace(t, pool)
	actorID := testutil.SeedUser(t, pool)

	tok, raw, err := store.CreateAPIToken(ctx, ws, actorID, "ci-token", []string{organization.ScopeEventsRead}, nil)
	if err != nil {
		t.Fatalf("create token: %v", err)
	}
	if raw == tok.Name {
		t.Fatal("raw token must not equal stored fields")
	}
	if len(raw) < 4 || raw[:4] != "wsk_" {
		t.Fatalf("expected wsk_ prefix, got %s", raw)
	}

	tc, err := store.ValidateAPIToken(ctx, raw)
	if err != nil {
		t.Fatalf("validate token: %v", err)
	}
	if tc.WorkspaceID != ws || len(tc.Scopes) != 1 || tc.Scopes[0] != organization.ScopeEventsRead {
		t.Fatalf("unexpected token context: %+v", tc)
	}

	tokens, err := store.ListAPITokens(ctx, ws)
	if err != nil {
		t.Fatalf("list tokens: %v", err)
	}
	if len(tokens) != 1 {
		t.Fatalf("expected 1 token, got %d", len(tokens))
	}

	if err := store.RevokeAPIToken(ctx, tok.ID); err != nil {
		t.Fatalf("revoke token: %v", err)
	}
	if _, err := store.ValidateAPIToken(ctx, raw); err == nil {
		t.Fatal("expected revoked token to fail validation")
	}
}

func TestAPITokenInvalidScopeRejected(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	_, ws, _ := testutil.SeedWorkspace(t, pool)
	if _, _, err := store.CreateAPIToken(ctx, ws, testutil.SeedUser(t, pool), "bad", []string{"not:a:scope"}, nil); err == nil {
		t.Fatal("expected invalid scope to be rejected")
	}
}

func TestAuditLogWriteAndList(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	orgID, ws, _ := testutil.SeedWorkspace(t, pool)
	actorID := testutil.SeedUser(t, pool)
	resourceID := uuid.New()

	if err := store.AuditWithInput(ctx, organization.AuditInput{
		OrganizationID: &orgID,
		WorkspaceID:    &ws,
		ActorUserID:    &actorID,
		Action:         "workspace.created",
		ResourceType:   "workspace",
		ResourceID:     &resourceID,
		Metadata:       map[string]any{"name": "Staging"},
	}); err != nil {
		t.Fatalf("audit: %v", err)
	}

	entries, total, err := store.ListAudit(ctx, orgID, organization.AuditFilter{})
	if err != nil {
		t.Fatalf("list audit: %v", err)
	}
	if total != 1 || len(entries) != 1 {
		t.Fatalf("expected 1 audit entry, got total=%d len=%d", total, len(entries))
	}
	if entries[0].Action != "workspace.created" || entries[0].WorkspaceID == nil || *entries[0].WorkspaceID != ws {
		t.Fatalf("unexpected audit entry: %+v", entries[0])
	}

	filtered, total, err := store.ListAudit(ctx, orgID, organization.AuditFilter{Action: "something.else"})
	if err != nil {
		t.Fatalf("list audit filtered: %v", err)
	}
	if total != 0 || len(filtered) != 0 {
		t.Fatalf("expected no entries for unmatched action filter, got %d", total)
	}
}

func TestOrganizationLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	org, _, _, err := store.ProvisionPersonal(ctx, ownerID, "owner@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}

	if err := store.SetOrganizationActive(ctx, org.ID, false); err != nil {
		t.Fatalf("disable: %v", err)
	}
	got, err := store.GetOrganization(ctx, org.ID)
	if err != nil {
		t.Fatalf("get org: %v", err)
	}
	if got.IsActive {
		t.Fatal("expected organization to be inactive")
	}

	if err := store.SetOrganizationActive(ctx, org.ID, true); err != nil {
		t.Fatalf("restore: %v", err)
	}
	got, _ = store.GetOrganization(ctx, org.ID)
	if !got.IsActive {
		t.Fatal("expected organization to be active again")
	}
}

func TestTransferOwnership(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	newOwnerID := testutil.SeedUser(t, pool)
	org, _, _, err := store.ProvisionPersonal(ctx, ownerID, "owner2@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3)`, org.ID, newOwnerID, organization.RoleAdmin); err != nil {
		t.Fatalf("seed member: %v", err)
	}

	if err := store.TransferOwnership(ctx, org.ID, ownerID, newOwnerID); err != nil {
		t.Fatalf("transfer ownership: %v", err)
	}

	newRole, err := store.RoleForUser(ctx, org.ID, newOwnerID)
	if err != nil || newRole != organization.RoleOwner {
		t.Fatalf("expected new owner role, got %s (%v)", newRole, err)
	}
	oldRole, err := store.RoleForUser(ctx, org.ID, ownerID)
	if err != nil || oldRole != organization.RoleAdmin {
		t.Fatalf("expected old owner demoted to admin, got %s (%v)", oldRole, err)
	}

	// Transfer to a non-member must fail.
	if err := store.TransferOwnership(ctx, org.ID, newOwnerID, testutil.SeedUser(t, pool)); err == nil {
		t.Fatal("expected transfer to a non-member to fail")
	}
}

func TestInvitationLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	org, _, _, err := store.ProvisionPersonal(ctx, ownerID, "invite@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}

	if _, _, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleOwner); err == nil {
		t.Fatal("expected invitation with owner role to be rejected")
	}

	invite, token, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleDeveloper)
	if err != nil {
		t.Fatalf("create invitation: %v", err)
	}
	if invite.Role != organization.RoleDeveloper {
		t.Fatalf("unexpected invite role: %s", invite.Role)
	}

	newUserID := testutil.SeedUser(t, pool)
	orgID, err := store.AcceptInvitation(ctx, token, newUserID)
	if err != nil {
		t.Fatalf("accept invitation: %v", err)
	}
	if orgID != org.ID {
		t.Fatalf("expected org id %s, got %s", org.ID, orgID)
	}
	role, err := store.RoleForUser(ctx, org.ID, newUserID)
	if err != nil || role != organization.RoleDeveloper {
		t.Fatalf("expected developer role, got %s (%v)", role, err)
	}

	if _, err := store.AcceptInvitation(ctx, token, testutil.SeedUser(t, pool)); err == nil {
		t.Fatal("expected accepting an already-accepted invitation to fail")
	}

	if _, err := store.AcceptInvitation(ctx, "not-a-real-token", testutil.SeedUser(t, pool)); err == nil {
		t.Fatal("expected garbage token to fail")
	}
}
