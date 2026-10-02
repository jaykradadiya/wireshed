# ADR 0006: Workspace-scoped team members and roles

## Status

Accepted

## Context

WireShed multi-tenancy already models organization-level membership and roles. All org members could access every workspace in that org, with no per-workspace team boundaries.

## Decision

1. Add `workspace_members` with roles `admin`, `developer`, and `viewer`.
2. Seed workspace members from organization members when a workspace is created or when a user accepts an org invitation.
3. Organization owners and admins retain implicit full access to all workspaces; other org members require a `workspace_members` row.
4. Expose CRUD APIs under `/v1/workspaces/{id}/members` and a workspace settings UI for member management.

## Consequences

- Teams can restrict developers and viewers to specific workspaces within an org.
- Authorization checks consult workspace membership after org owner/admin bypass.
- Existing workspaces are backfilled via migration so current users keep access.
