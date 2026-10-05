import type {
  AuditEntry,
  Endpoint,
  EndpointStats,
  EventDetail,
  IPRule,
  Invitation,
  OrgMember,
  OrgRole,
  Organization,
  ReplayJob,
  SystemMetrics,
  User,
  WebhookEvent,
  Workspace,
  WorkspaceApiToken,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceTokenScope,
  CreateFeedbackPayload,
  FeedbackItem,
  FeedbackListResponse,
  FeedbackStats,
  UpdateFeedbackPayload,
} from '../types'
import { apiURL } from './apiBase'
import { clearAuthToken, getAuthToken, getDeviceID, getEndpointToken } from './auth'

const ADMIN_KEY_STORAGE = 'wireshed_admin_key'

export function getAdminKey(): string {
  return localStorage.getItem(ADMIN_KEY_STORAGE) || ''
}

export function setAdminKey(key: string): void {
  localStorage.setItem(ADMIN_KEY_STORAGE, key)
}

export async function getEndpointBySlug(slug: string): Promise<{ endpoint: Endpoint; public_url: string }> {
  return request<{ endpoint: Endpoint; public_url: string }>(`/v1/endpoints/${slug}`, undefined, slug)
}

async function request<T>(path: string, init?: RequestInit, slug?: string): Promise<T> {
  const headers = new Headers(init?.headers)
  headers.set('X-Device-ID', getDeviceID())
  const token = getAuthToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  } else {
    const adminKey = getAdminKey()
    if (adminKey) {
      headers.set('X-Admin-Key', adminKey)
    }
  }
  if (slug) {
    const epToken = getEndpointToken(slug)
    if (epToken) {
      headers.set('X-Endpoint-Token', epToken)
    }
  }
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(apiURL(path), { ...init, headers })
  if (!res.ok) {
    if (res.status === 401 && path.startsWith('/v1/auth/me')) {
      const token = getAuthToken()
      if (token) {
        clearAuthToken()
      }
    }
    const text = await res.text()
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed.error === 'string') {
        throw new Error(parsed.error)
      }
    } catch (e) {
      if (e instanceof Error && e.message !== text) {
        throw e
      }
    }
    if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
      throw new Error(
        `API request to ${path} failed (${res.status}). Server returned HTML instead of JSON. Ensure VITE_API_BASE_URL is set in Cloudflare or configured in Settings.`
      )
    }
    throw new Error(text || res.statusText)
  }
  if (res.status === 204) {
    return undefined as T
  }
  const text = await res.text()
  if (!text) {
    return undefined as T
  }
  try {
    return JSON.parse(text) as T
  } catch (err) {
    if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
      throw new Error(
        `API endpoint ${path} returned HTML instead of JSON. Frontend is missing VITE_API_BASE_URL or cannot reach the backend API.`
      )
    }
    throw err
  }
}

export async function login(email: string, password: string): Promise<{ user: User; token: string }> {
  return request('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function signup(email: string, password: string): Promise<{ user: User; token: string }> {
  return request('/v1/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function getMe(): Promise<{ user: User; is_impersonate: boolean }> {
  return request('/v1/auth/me')
}

export async function claimEndpoints(): Promise<{ claimed: number }> {
  return request('/v1/endpoints/claim', { method: 'POST' })
}

export async function getAdminMetrics(): Promise<SystemMetrics> {
  return request('/v1/admin/metrics')
}

export async function getAdminUsers(): Promise<{ users: User[] }> {
  return request('/v1/admin/users')
}

export async function impersonateUser(targetUserId: string): Promise<{ target_user: User; token: string }> {
  return request(`/v1/admin/users/${targetUserId}/impersonate`, { method: 'POST' })
}

export async function getAdminConfig(): Promise<{ configs: Record<string, any> }> {
  return request('/v1/admin/config')
}

export async function patchAdminConfig(configs: Record<string, any>): Promise<{ status: string }> {
  return request('/v1/admin/config', {
    method: 'PATCH',
    body: JSON.stringify(configs),
  })
}

export interface PruneResult {
  status: string
  deleted_excess_events?: number
  deleted_expired_events?: number
  duration_ms?: number
  effective_limit?: number
  message?: string
  triggered_at?: string
}

export async function triggerAdminPrune(options?: { async?: boolean; limit?: number }): Promise<PruneResult> {
  const params = new URLSearchParams()
  if (options?.async) params.set('async', 'true')
  if (options?.limit) params.set('limit', String(options.limit))
  const qs = params.toString()
  return request(`/v1/admin/prune${qs ? `?${qs}` : ''}`, {
    method: 'POST',
  })
}

export async function triggerEndpointPrune(
  endpointId: string,
): Promise<{ status: string; deleted_events: number; duration_ms: number }> {
  return request(`/v1/endpoints/${endpointId}/prune`, {
    method: 'POST',
  })
}

export async function getAdminEndpoints(): Promise<{ endpoints: Endpoint[]; total_analytics?: EndpointStats }> {
  return request('/v1/admin/endpoints')
}

export async function getAdminOrganizations(): Promise<{ organizations: Organization[] }> {
  return request('/v1/admin/organizations')
}

export async function listEndpoints(scope?: { workspaceId?: string }): Promise<Endpoint[]> {
  const params = new URLSearchParams()
  if (scope?.workspaceId) params.set('workspace_id', scope.workspaceId)
  const qs = params.toString()
  const data = await request<{ endpoints: Endpoint[] }>(`/v1/endpoints${qs ? `?${qs}` : ''}`)
  return data.endpoints
}

export async function createEndpoint(input: {
  name: string
  slug?: string
  forward_to?: string
  visibility?: 'public' | 'private'
  custom_response_code?: number
  custom_response_body?: string
  workspace_id?: string
}): Promise<{ endpoint: Endpoint; public_url: string }> {
  return request('/v1/endpoints', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function patchEndpoint(
  id: string,
  input: {
    name?: string
    forward_to?: string
    is_active?: boolean
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
    is_paused?: boolean
    maintenance_reason?: string
    max_body_bytes?: number
    rate_limit_per_minute?: number
    response_mode?: 'immediate' | 'wait_for_forward'
    retention_hours?: number
    max_stored_events?: number
    retry_max_attempts?: number
    retry_window_hours?: number
    retry_initial_delay_seconds?: number
    retry_backoff_multiplier?: number
    strict_ordering?: boolean
    delivery_receiver_user_id?: string
  },
): Promise<{ endpoint: Endpoint; public_url: string }> {
  return request(`/v1/endpoints/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export async function deleteEndpoint(id: string): Promise<void> {
  return request<void>(`/v1/endpoints/${id}`, { method: 'DELETE' })
}

export const EVENT_PAGE_SIZE = 50

export async function listEvents(
  slug: string,
  opts?: { limit?: number; offset?: number },
): Promise<WebhookEvent[]> {
  const params = new URLSearchParams()
  if (opts?.limit != null) params.set('limit', String(opts.limit))
  if (opts?.offset != null) params.set('offset', String(opts.offset))
  const qs = params.toString()
  const path = `/v1/endpoints/${encodeURIComponent(slug)}/events${qs ? `?${qs}` : ''}`
  const data = await request<{ events: WebhookEvent[] }>(path, undefined, slug)
  return data.events
}

export async function getEvent(id: string, slug?: string): Promise<EventDetail> {
  return request(`/v1/events/${id}`, undefined, slug)
}

export async function replayEvent(id: string, slug?: string): Promise<{ event_id: string; status: string }> {
  return request(`/v1/events/${id}/replay`, { method: 'POST' }, slug)
}

export async function deleteEvent(id: string, slug?: string): Promise<void> {
  return request<void>(`/v1/events/${id}`, { method: 'DELETE' }, slug)
}

export async function sendTest(slug: string): Promise<{ event_id: string; status: string }> {
  return request(`/v1/endpoints/${encodeURIComponent(slug)}/test`, { method: 'POST' }, slug)
}

export async function getIPRules(endpointId: string): Promise<IPRule[]> {
  const data = await request<{ rules: IPRule[] }>(`/v1/endpoints/${endpointId}/ip-rules`)
  return data.rules
}

export async function replaceIPRules(
  endpointId: string,
  rules: { cidr: string; action: 'allow' | 'block' }[],
): Promise<IPRule[]> {
  const data = await request<{ rules: IPRule[] }>(`/v1/endpoints/${endpointId}/ip-rules`, {
    method: 'PUT',
    body: JSON.stringify({ rules }),
  })
  return data.rules
}

// --- Organizations ---

export async function listOrganizations(): Promise<Organization[]> {
  const data = await request<{ organizations: Organization[] }>('/v1/organizations')
  return data.organizations
}

export async function getOrganization(orgId: string): Promise<Organization> {
  const data = await request<{ organization: Organization }>(`/v1/organizations/${orgId}`)
  return data.organization
}

export async function disableOrganization(orgId: string, reason?: string): Promise<void> {
  return request<void>(`/v1/organizations/${orgId}/disable`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export async function restoreOrganization(orgId: string, reason?: string): Promise<void> {
  return request<void>(`/v1/organizations/${orgId}/restore`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export async function transferOwnership(orgId: string, newOwnerUserId: string, reason?: string): Promise<void> {
  return request<void>(`/v1/organizations/${orgId}/transfer-ownership`, {
    method: 'POST',
    body: JSON.stringify({ new_owner_user_id: newOwnerUserId, reason }),
  })
}

export async function listOrganizationMembers(orgId: string): Promise<OrgMember[]> {
  const data = await request<{ members: OrgMember[] }>(`/v1/organizations/${orgId}/members`)
  return data.members
}

export async function setOrganizationMemberRole(orgId: string, userId: string, role: OrgRole, reason?: string): Promise<void> {
  return request<void>(`/v1/organizations/${orgId}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role, reason }),
  })
}

export async function createInvitation(orgId: string, role: OrgRole, email: string): Promise<{ invitation: Invitation; token: string }> {
  return request(`/v1/organizations/${orgId}/invitations`, {
    method: 'POST',
    body: JSON.stringify({ role, email }),
  })
}

export async function acceptInvitation(token: string): Promise<{ organization_id: string }> {
  return request('/v1/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export interface AuditLogFilter {
  workspace_id?: string
  actor_user_id?: string
  resource_id?: string
  resource_type?: string
  action?: string
  since?: string
  until?: string
  limit?: number
  offset?: number
}

export async function listAuditLog(
  orgId: string,
  filter?: AuditLogFilter,
): Promise<{ entries: AuditEntry[]; total: number; limit: number; offset: number }> {
  const params = new URLSearchParams()
  if (filter) {
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
  }
  const qs = params.toString()
  return request(`/v1/organizations/${orgId}/audit-log${qs ? `?${qs}` : ''}`)
}

// --- Workspaces ---

export async function listWorkspaces(orgId: string): Promise<Workspace[]> {
  const data = await request<{ workspaces: Workspace[] }>(`/v1/organizations/${orgId}/workspaces`)
  return data.workspaces
}

export async function createWorkspace(orgId: string, name: string): Promise<Workspace> {
  const data = await request<{ workspace: Workspace }>(`/v1/organizations/${orgId}/workspaces`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
  return data.workspace
}

export async function updateWorkspace(
  workspaceId: string,
  input: { name?: string; retention_hours?: number; clear_retention?: boolean },
): Promise<Workspace> {
  const data = await request<{ workspace: Workspace }>(`/v1/workspaces/${workspaceId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
  return data.workspace
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  return request<void>(`/v1/workspaces/${workspaceId}`, { method: 'DELETE' })
}

export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const data = await request<{ members: WorkspaceMember[] }>(`/v1/workspaces/${workspaceId}/members`)
  return data.members
}

export async function addWorkspaceMember(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
): Promise<WorkspaceMember> {
  const data = await request<{ member: WorkspaceMember }>(`/v1/workspaces/${workspaceId}/members`, {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, role }),
  })
  return data.member
}

export async function setWorkspaceMemberRole(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
): Promise<void> {
  return request<void>(`/v1/workspaces/${workspaceId}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  })
}

export async function removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
  return request<void>(`/v1/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' })
}

// --- Workspace API tokens ---

export async function listWorkspaceTokens(workspaceId: string): Promise<WorkspaceApiToken[]> {
  const data = await request<{ tokens: WorkspaceApiToken[] }>(`/v1/workspaces/${workspaceId}/tokens`)
  return data.tokens
}

export async function createWorkspaceToken(
  workspaceId: string,
  input: { name: string; scopes: WorkspaceTokenScope[]; endpoint_ids?: string[] },
): Promise<{ token: WorkspaceApiToken; secret: string }> {
  return request(`/v1/workspaces/${workspaceId}/tokens`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function revokeWorkspaceToken(tokenId: string): Promise<void> {
  return request<void>(`/v1/workspace-tokens/${tokenId}`, { method: 'DELETE' })
}

// --- Dead letters ---

export async function listDeadLetters(
  slug: string,
  opts?: { limit?: number; offset?: number },
): Promise<{ events: WebhookEvent[]; total: number }> {
  const params = new URLSearchParams()
  if (opts?.limit != null) params.set('limit', String(opts.limit))
  if (opts?.offset != null) params.set('offset', String(opts.offset))
  const qs = params.toString()
  return request(`/v1/endpoints/${encodeURIComponent(slug)}/dead-letters${qs ? `?${qs}` : ''}`, undefined, slug)
}

export async function discardDeadLetters(slug: string, eventIds?: string[]): Promise<{ discarded: number }> {
  return request(
    `/v1/endpoints/${encodeURIComponent(slug)}/dead-letters/discard`,
    { method: 'POST', body: JSON.stringify({ event_ids: eventIds ?? [] }) },
    slug,
  )
}

export async function requeueDeadLetters(slug: string, eventIds?: string[]): Promise<{ requeued: number }> {
  return request(
    `/v1/endpoints/${encodeURIComponent(slug)}/dead-letters/requeue`,
    { method: 'POST', body: JSON.stringify({ event_ids: eventIds ?? [] }) },
    slug,
  )
}

// --- Replay jobs ---

export interface ReplayJobFilter {
  status?: string
  event_id?: string
  method?: string
  payload?: string
  ip?: string
  from?: string
  to?: string
}

export async function createReplayJob(slug: string, filter?: ReplayJobFilter): Promise<ReplayJob> {
  const params = new URLSearchParams()
  if (filter) {
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
  }
  const qs = params.toString()
  const data = await request<{ job: ReplayJob }>(
    `/v1/endpoints/${encodeURIComponent(slug)}/replays${qs ? `?${qs}` : ''}`,
    { method: 'POST' },
    slug,
  )
  return data.job
}

export async function listReplayJobs(slug: string, limit?: number): Promise<ReplayJob[]> {
  const qs = limit != null ? `?limit=${limit}` : ''
  const data = await request<{ jobs: ReplayJob[] }>(`/v1/endpoints/${encodeURIComponent(slug)}/replays${qs}`, undefined, slug)
  return data.jobs
}

export async function getReplayJob(jobId: string): Promise<ReplayJob> {
  const data = await request<{ job: ReplayJob }>(`/v1/replays/${jobId}`)
  return data.job
}

// --- Feedback ---

export async function submitFeedback(payload: CreateFeedbackPayload): Promise<FeedbackItem> {
  return request<FeedbackItem>('/v1/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getAdminFeedback(params?: {
  category?: string
  status?: string
  search?: string
  limit?: number
  offset?: number
}): Promise<FeedbackListResponse> {
  const sp = new URLSearchParams()
  if (params?.category) sp.set('category', params.category)
  if (params?.status) sp.set('status', params.status)
  if (params?.search) sp.set('search', params.search)
  if (params?.limit != null) sp.set('limit', String(params.limit))
  if (params?.offset != null) sp.set('offset', String(params.offset))
  const qs = sp.toString()
  return request<FeedbackListResponse>(`/v1/admin/feedback${qs ? `?${qs}` : ''}`)
}

export async function getAdminFeedbackStats(): Promise<FeedbackStats> {
  return request<FeedbackStats>('/v1/admin/feedback/stats')
}

export async function updateAdminFeedback(id: string, payload: UpdateFeedbackPayload): Promise<FeedbackItem> {
  return request<FeedbackItem>(`/v1/admin/feedback/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteAdminFeedback(id: string): Promise<void> {
  return request<void>(`/v1/admin/feedback/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

