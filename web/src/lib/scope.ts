const ORG_KEY = 'wireshed_scope_organization_id'
const WORKSPACE_KEY = 'wireshed_scope_workspace_id'

export type ScopeIds = {
  organizationId: string | null
  workspaceId: string | null
}

export function loadScope(): ScopeIds {
  return {
    organizationId: localStorage.getItem(ORG_KEY),
    workspaceId: localStorage.getItem(WORKSPACE_KEY),
  }
}

export function saveScope(scope: ScopeIds): void {
  if (scope.organizationId) {
    localStorage.setItem(ORG_KEY, scope.organizationId)
  } else {
    localStorage.removeItem(ORG_KEY)
  }
  if (scope.workspaceId) {
    localStorage.setItem(WORKSPACE_KEY, scope.workspaceId)
  } else {
    localStorage.removeItem(WORKSPACE_KEY)
  }
}

export function clearScope(): void {
  localStorage.removeItem(ORG_KEY)
  localStorage.removeItem(WORKSPACE_KEY)
}
