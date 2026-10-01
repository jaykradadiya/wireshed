export type ForwardingStatus =
  | 'RECEIVED'
  | 'FORWARDING'
  | 'FORWARDED'
  | 'FAILED'
  | 'QUEUED'
  | 'RETRY_SCHEDULED'
  | 'DEAD_LETTERED'

export interface User {
  id: string
  email: string
  role: 'super_admin' | 'user'
  is_active: boolean
  created_at: string
}

export interface Endpoint {
  id: string
  name: string
  slug: string
  secret_key?: string
  forward_to: string
  user_id?: string | null
  device_id?: string
  visibility?: 'public' | 'private'
  custom_response_code?: number
  custom_response_body?: string
  is_active: boolean
  is_paused?: boolean
  maintenance_reason?: string
  max_body_bytes?: number | null
  rate_limit_per_minute?: number | null
  response_mode?: 'immediate' | 'wait_for_forward'
  retention_hours?: number | null
  retry_max_attempts?: number
  retry_window_hours?: number
  retry_initial_delay_seconds?: number
  retry_backoff_multiplier?: number
  strict_ordering?: boolean
  delivery_receiver_user_id?: string | null
  created_at: string
  public_url?: string
}

export interface WebhookEvent {
  id: string
  endpoint_id: string
  method: string
  path: string
  headers: Record<string, string> | string
  query_params: Record<string, string> | string
  body?: unknown
  raw_body: string
  content_type?: string
  ip_address?: string
  received_at: string
  forwarding_status: ForwardingStatus
  forwarded_at?: string | null
  attempt_count: number
  last_error?: string | null
}

export interface EventAttempt {
  id: string
  event_id: string
  endpoint_target: string
  response_status?: number | null
  response_headers?: Record<string, string> | string
  response_body?: string | null
  duration_ms: number
  attempted_at: string
  error?: string | null
}

export interface TunnelAck {
  id: string
  event_id: string
  endpoint_target: string
  status_code: number | null
  duration_ms: number
  attempted_at: string
  error?: string | null
  response_body?: string | null
  response_headers?: Record<string, string> | string
}

export interface WebhookEventView {
  event: WebhookEvent
  endpoint_slug: string
  status_code: number | null
  acks: readonly TunnelAck[]
}

export interface EventDetail {
  event: WebhookEvent
  attempts: EventAttempt[]
}

export interface SystemMetrics {
  database_size_bytes: number
  database_size_pretty: string
  total_events: number
  total_endpoints: number
  total_users: number
  heap_alloc_bytes: number
  num_goroutines: number
  active_ws_connections: number
}

export interface DispatchFrame {
  type: 'event:dispatch'
  event_id: string
  method: string
  path: string
  headers: Record<string, string>
  query_params: Record<string, string>
  raw_body: string
  forward_to: string
}

export interface AckFrame {
  type: 'event:ack'
  event_id: string
  status_code: number
  headers: Record<string, string>
  body: string
  duration_ms: number
  error?: string
}

export interface UpdatedFrame {
  type: 'event:updated'
  event_id: string
  forwarding_status: ForwardingStatus
  attempt_count: number
  forwarded_at?: string | null
  last_error?: string | null
}

export type BridgeFrame = DispatchFrame | UpdatedFrame | { type: string }
