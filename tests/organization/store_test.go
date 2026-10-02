package organization_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/wireshed/wireshed/internal/organization"
	"github.com/wireshed/wireshed/tests/testutil"
)

func TestProvisionPersonalCreatesOrgWorkspace(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	userID := testutil.SeedUser(t, pool)
	org, ws, err := store.ProvisionPersonal(ctx, userID, "alice@example.com")
	if err != nil {
		t.Fatalf("provision personal: %v", err)
	}
	if org.Name != "alice@example.com's Organization" {
		t.Fatalf("unexpected org name: %s", org.Name)
	}
	if ws.Name != "Default" || ws.OrganizationID != org.ID {
		t.Fatalf("unexpected workspace: %+v", ws)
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

	all, err := store.ListAll(ctx)
	if err != nil {
		t.Fatalf("list all: %v", err)
	}
	if len(all) != 1 || all[0].ID != org.ID {
		t.Fatalf("unexpected list all: %+v", all)
	}
}

func TestWorkspaceCRUD(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	orgID, firstWorkspaceID := testutil.SeedWorkspace(t, pool)

	ws, err := store.CreateWorkspace(ctx, orgID, "Staging")
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	if ws.Name != "Staging" {
		t.Fatalf("unexpected workspace name: %s", ws.Name)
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

	orgID, _ := testutil.SeedWorkspace(t, pool)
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

func TestResolveDefaultWorkspace(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	userID := testutil.SeedUser(t, pool)
	if _, err := store.ResolveDefaultWorkspace(ctx, userID); err != organization.ErrNoDefaultScope {
		t.Fatalf("want ErrNoDefaultScope for user with no org, got %v", err)
	}

	_, ws, err := store.ProvisionPersonal(ctx, userID, "bob@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	gotWs, err := store.ResolveDefaultWorkspace(ctx, userID)
	if err != nil {
		t.Fatalf("resolve default workspace: %v", err)
	}
	if gotWs != ws.ID {
		t.Fatalf("expected default workspace %s, got %s", ws.ID, gotWs)
	}
}

func TestAPITokenLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	_, ws := testutil.SeedWorkspace(t, pool)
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

	_, ws := testutil.SeedWorkspace(t, pool)
	if _, _, err := store.CreateAPIToken(ctx, ws, testutil.SeedUser(t, pool), "bad", []string{"not:a:scope"}, nil); err == nil {
		t.Fatal("expected invalid scope to be rejected")
	}
}

func TestAuditLogWriteAndList(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	orgID, ws := testutil.SeedWorkspace(t, pool)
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
	org, _, err := store.ProvisionPersonal(ctx, ownerID, "owner@example.com")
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

func TestSetMemberRoleGuards(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	adminID := testutil.SeedUser(t, pool)
	devID := testutil.SeedUser(t, pool)
	org, _, err := store.ProvisionPersonal(ctx, ownerID, "roles@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3),($1,$4,$5)`,
		org.ID, adminID, organization.RoleAdmin, devID, organization.RoleDeveloper); err != nil {
		t.Fatalf("seed members: %v", err)
	}

	if err := store.SetMemberRole(ctx, org.ID, adminID, adminID, organization.RoleViewer); err == nil {
		t.Fatal("expected self role change to fail")
	} else if !errors.Is(err, organization.ErrCannotChangeOwnRole) {
		t.Fatalf("expected ErrCannotChangeOwnRole, got %v", err)
	}

	if err := store.SetMemberRole(ctx, org.ID, adminID, ownerID, organization.RoleAdmin); err == nil {
		t.Fatal("expected owner role change to fail")
	} else if !errors.Is(err, organization.ErrCannotChangeOwner) {
		t.Fatalf("expected ErrCannotChangeOwner, got %v", err)
	}

	if err := store.SetMemberRole(ctx, org.ID, adminID, devID, organization.RoleViewer); err != nil {
		t.Fatalf("expected admin to change developer role: %v", err)
	}
	role, err := store.RoleForUser(ctx, org.ID, devID)
	if err != nil || role != organization.RoleViewer {
		t.Fatalf("expected viewer, got %s (%v)", role, err)
	}
}

func TestTransferOwnership(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	newOwnerID := testutil.SeedUser(t, pool)
	org, _, err := store.ProvisionPersonal(ctx, ownerID, "owner2@example.com")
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
	org, _, err := store.ProvisionPersonal(ctx, ownerID, "invite@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}

	if _, _, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleOwner, "a@example.com"); err == nil {
		t.Fatal("expected invitation with owner role to be rejected")
	}
	if _, _, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleDeveloper, ""); err == nil {
		t.Fatal("expected empty invite email to be rejected")
	}
	if _, _, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleDeveloper, "not-an-email"); err == nil {
		t.Fatal("expected invalid invite email to be rejected")
	}

	const inviteEmail = "Dev.Invitee@Example.COM"
	invite, token, err := store.CreateInvitation(ctx, org.ID, ownerID, organization.RoleDeveloper, inviteEmail)
	if err != nil {
		t.Fatalf("create invitation: %v", err)
	}
	if invite.Role != organization.RoleDeveloper {
		t.Fatalf("unexpected invite role: %s", invite.Role)
	}
	if invite.Email != "dev.invitee@example.com" {
		t.Fatalf("expected normalized invite email, got %q", invite.Email)
	}

	wrongUserID := testutil.SeedUserWithEmail(t, pool, "wrong@example.com")
	if _, err := store.AcceptInvitation(ctx, token, wrongUserID, "wrong@example.com"); err == nil {
		t.Fatal("expected email mismatch to reject accept")
	} else if !errors.Is(err, organization.ErrInviteEmailMismatch) {
		t.Fatalf("expected ErrInviteEmailMismatch, got %v", err)
	}

	newUserID := testutil.SeedUserWithEmail(t, pool, "dev.invitee@example.com")
	orgID, err := store.AcceptInvitation(ctx, token, newUserID, "Dev.Invitee@Example.COM")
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

	if _, err := store.AcceptInvitation(ctx, token, testutil.SeedUser(t, pool), "dev.invitee@example.com"); err == nil {
		t.Fatal("expected accepting an already-accepted invitation to fail")
	}

	if _, err := store.AcceptInvitation(ctx, "not-a-real-token", testutil.SeedUser(t, pool), "x@example.com"); err == nil {
		t.Fatal("expected garbage token to fail")
	}
}

func TestWorkspaceMembersLifecycle(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	devID := testutil.SeedUser(t, pool)
	viewerID := testutil.SeedUser(t, pool)
	org, ws, err := store.ProvisionPersonal(ctx, ownerID, "ws-members@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3),($1,$4,$5)`,
		org.ID, devID, organization.RoleDeveloper, viewerID, organization.RoleViewer); err != nil {
		t.Fatalf("seed org members: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1,$2,$3),($1,$4,$5)
	`, ws.ID, devID, organization.RoleDeveloper, viewerID, organization.RoleViewer); err != nil {
		t.Fatalf("seed workspace members: %v", err)
	}

	members, err := store.ListWorkspaceMembers(ctx, ws.ID)
	if err != nil {
		t.Fatalf("list workspace members: %v", err)
	}
	if len(members) != 3 {
		t.Fatalf("expected 3 workspace members, got %d", len(members))
	}

	_, orgRole, err := store.WorkspaceBelongsToUser(ctx, ws.ID, ownerID)
	if err != nil || orgRole != organization.RoleOwner {
		t.Fatalf("owner access: role=%s err=%v", orgRole, err)
	}
	_, devRole, err := store.WorkspaceBelongsToUser(ctx, ws.ID, devID)
	if err != nil || devRole != organization.RoleDeveloper {
		t.Fatalf("developer access: role=%s err=%v", devRole, err)
	}

	if err := store.SetWorkspaceMemberRole(ctx, ws.ID, ownerID, devID, organization.RoleViewer); err != nil {
		t.Fatalf("set workspace member role: %v", err)
	}
	if err := store.RemoveWorkspaceMember(ctx, ws.ID, ownerID, viewerID); err != nil {
		t.Fatalf("remove workspace member: %v", err)
	}
	if _, _, err := store.WorkspaceBelongsToUser(ctx, ws.ID, viewerID); err == nil {
		t.Fatal("removed member should lose workspace access")
	}

	if err := store.SetWorkspaceMemberRole(ctx, ws.ID, devID, devID, organization.RoleAdmin); err == nil {
		t.Fatal("expected self role change to fail")
	} else if !errors.Is(err, organization.ErrCannotChangeOwnRole) {
		t.Fatalf("expected ErrCannotChangeOwnRole, got %v", err)
	}

	if err := store.RemoveWorkspaceMember(ctx, ws.ID, ownerID, ownerID); err == nil {
		t.Fatal("expected self removal to fail")
	} else if !errors.Is(err, organization.ErrCannotRemoveSelf) {
		t.Fatalf("expected ErrCannotRemoveSelf, got %v", err)
	}
}

func TestCreateWorkspaceSeedsMembers(t *testing.T) {
	pool := testutil.Open(t)
	testutil.Reset(t, pool)
	ctx := context.Background()
	store := organization.NewStore(pool)

	ownerID := testutil.SeedUser(t, pool)
	devID := testutil.SeedUser(t, pool)
	org, defaultWs, err := store.ProvisionPersonal(ctx, ownerID, "seed@example.com")
	if err != nil {
		t.Fatalf("provision: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1,$2,$3)`,
		org.ID, devID, organization.RoleDeveloper); err != nil {
		t.Fatalf("seed developer: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1,$2,$3)`,
		defaultWs.ID, devID, organization.RoleDeveloper); err != nil {
		t.Fatalf("seed developer on default workspace: %v", err)
	}

	ws, err := store.CreateWorkspace(ctx, org.ID, "Team")
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	members, err := store.ListWorkspaceMembers(ctx, ws.ID)
	if err != nil {
		t.Fatalf("list members: %v", err)
	}
	if len(members) != 2 {
		t.Fatalf("expected 2 seeded members, got %d", len(members))
	}

	list, err := store.ListWorkspacesForUser(ctx, org.ID, devID)
	if err != nil {
		t.Fatalf("list workspaces for developer: %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("developer should see both workspaces, got %d", len(list))
	}

	if err := store.RemoveWorkspaceMember(ctx, ws.ID, ownerID, devID); err != nil {
		t.Fatalf("remove developer from new workspace: %v", err)
	}
	list, err = store.ListWorkspacesForUser(ctx, org.ID, devID)
	if err != nil {
		t.Fatalf("list workspaces after removal: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("developer should only see default workspace, got %d", len(list))
	}
}
