import type { Endpoint, EventDetail, WebhookEvent } from '../types'
import { apiURL } from './apiBase'

const ADMIN_KEY_STORAGE = 'wireshed_admin_key'

export function getAdminKey(): string {
  return localStorage.getItem(ADMIN_KEY_STORAGE) || 'dev-admin-key'
}

export function setAdminKey(key: string): void {
  localStorage.setItem(ADMIN_KEY_STORAGE, key)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  headers.set('X-Admin-Key', getAdminKey())
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(apiURL(path), { ...init, headers })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
  return res.json() as Promise<T>
}

export async function listEndpoints(): Promise<Endpoint[]> {
  const data = await request<{ endpoints: Endpoint[] }>('/v1/endpoints')
  return data.endpoints
}

export async function createEndpoint(input: {
  name: string
  slug?: string
  forward_to?: string
}): Promise<{ endpoint: Endpoint; public_url: string }> {
  return request('/v1/endpoints', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function patchEndpoint(
  id: string,
  input: { name?: string; forward_to?: string; is_active?: boolean },
): Promise<{ endpoint: Endpoint; public_url: string }> {
  return request(`/v1/endpoints/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export async function deleteEndpoint(id: string): Promise<void> {
  const headers = new Headers()
  headers.set('X-Admin-Key', getAdminKey())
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
  const data = await request<{ events: WebhookEvent[] }>(path)
  return data.events
}

export async function getEvent(id: string): Promise<EventDetail> {
  return request(`/v1/events/${id}`)
}

export async function replayEvent(id: string): Promise<{ event_id: string; status: string }> {
  return request(`/v1/events/${id}/replay`, { method: 'POST' })
}

export async function deleteEvent(id: string): Promise<void> {
  const headers = new Headers()
  headers.set('X-Admin-Key', getAdminKey())
  const res = await fetch(apiURL(`/v1/events/${id}`), { method: 'DELETE', headers })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || res.statusText)
  }
}

export async function sendTest(slug: string): Promise<{ event_id: string; status: string }> {
  return request(`/v1/endpoints/${encodeURIComponent(slug)}/test`, { method: 'POST' })
}
