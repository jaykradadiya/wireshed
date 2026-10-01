import type { Endpoint, EventDetail, SystemMetrics, User, WebhookEvent } from '../types'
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
    if (res.status === 401 && path !== '/v1/auth/login' && path !== '/v1/auth/signup') {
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
    throw new Error(text || res.statusText)
  }
  return res.json() as Promise<T>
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

export async function getAdminEndpoints(): Promise<{ endpoints: Endpoint[] }> {
  return request('/v1/admin/endpoints')
}

export async function listEndpoints(): Promise<Endpoint[]> {
  const data = await request<{ endpoints: Endpoint[] }>('/v1/endpoints')
  return data.endpoints
}

export async function createEndpoint(input: {
  name: string
  slug?: string
  forward_to?: string
  visibility?: 'public' | 'private'
  custom_response_code?: number
  custom_response_body?: string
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
  const headers = new Headers()
  headers.set('X-Admin-Key', getAdminKey())
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  headers.set('X-Device-ID', getDeviceID())
  const res = await fetch(apiURL(`/v1/endpoints/${id}`), { method: 'DELETE', headers })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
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
  const headers = new Headers()
  headers.set('X-Admin-Key', getAdminKey())
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  headers.set('X-Device-ID', getDeviceID())
  if (slug) {
    const epToken = getEndpointToken(slug)
    if (epToken) headers.set('X-Endpoint-Token', epToken)
  }
  const res = await fetch(apiURL(`/v1/events/${id}`), { method: 'DELETE', headers })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
}

export async function sendTest(slug: string): Promise<{ event_id: string; status: string }> {
  return request(`/v1/endpoints/${encodeURIComponent(slug)}/test`, { method: 'POST' }, slug)
}
