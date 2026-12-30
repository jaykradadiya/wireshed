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
  max_stored_events?: number | null
  retry_max_attempts?: number
  retry_window_hours?: number
  retry_initial_delay_seconds?: number
  retry_backoff_multiplier?: number
  strict_ordering?: boolean
  delivery_receiver_user_id?: string | null
  workspace_id?: string | null
  created_by_user_id?: string | null
  created_at: string
  public_url?: string
  stats?: EndpointStats
}

export interface EndpointStats {
  total_events: number
  total_attempts: number
  forwarded: number
  failed: number
  retriggered: number
  success_rate: number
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
  /** Original bytes, sent only when the body is not valid text. */
  raw_body_base64?: string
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
  timeline: readonly EventTimelineEntry[]
}

export interface EventDetail {
  event: WebhookEvent
  attempts: EventAttempt[]
  timeline: EventTimelineEntry[]
}

export interface EventTimelineEntry {
  id: string
  event_id: string
  type: string
  message?: string
  metadata: Record<string, unknown> | null
  created_at: string
}

export interface EndpointVolumeMetric {
  id: string
  name: string
  slug: string
  event_count: number
}

export interface SystemMetrics {
  // Database Footprint
  database_size_bytes: number
  database_size_pretty: string
  total_events: number
  total_endpoints: number
  total_users: number

  // Go Runtime & Concurrency
  heap_alloc_bytes: number
  go_sys_bytes?: number
  num_goroutines: number
  active_ws_connections: number
  num_cpu?: number
  go_version?: string
  server_uptime_seconds?: number
  gc_pause_total_ms?: number
  num_gc?: number

  // Host & Container Hardware Telemetry
  system_total_memory_bytes?: number
  system_used_memory_bytes?: number
  system_memory_percent?: number
  process_rss_bytes?: number
  cpu_usage_percent?: number
  disk_total_bytes?: number
  disk_available_bytes?: number
  disk_used_percent?: number

  // Postgres Connection Pool
  pg_pool_max_conns?: number
  pg_pool_total_conns?: number
  pg_pool_idle_conns?: number
  pg_pool_acquired_conns?: number

  // Ingress & Traffic (Last 24h)
  events_24h?: number
  ingress_bytes_24h?: number
  ingress_bytes_pretty?: string

  // Webhook Delivery Pipeline Status
  status_forwarded?: number
  status_failed?: number
  status_queued?: number
  status_dead_lettered?: number
  delivery_success_rate?: number

  // Downstream Target Latency & Responses
  avg_delivery_duration_ms?: number
  p95_delivery_duration_ms?: number
  response_2xx?: number
  response_4xx?: number
  response_5xx?: number

  // Fleet Leaderboard
  top_endpoints?: EndpointVolumeMetric[]
}

export interface DispatchFrame {
  type: 'event:dispatch'
  event_id: string
  method: string
  path: string
  headers: Record<string, string>
  query_params: Record<string, string>
  raw_body: string
  /** Original bytes, sent only when the body is not valid text. */
  raw_body_base64?: string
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

export type OrgRole = 'owner' | 'admin' | 'developer' | 'viewer'

export type WorkspaceRole = 'admin' | 'developer' | 'viewer'

export interface Organization {
  id: string
  name: string
  is_active: boolean
  created_at: string
}

export interface Workspace {
  id: string
  organization_id: string
  name: string
  retention_hours?: number | null
  created_at: string
}


export interface OrgMember {
  organization_id: string
  user_id: string
  email: string
  role: OrgRole
  created_at: string
}

export interface WorkspaceMember {
  workspace_id: string
  user_id: string
  email: string
  role: WorkspaceRole
  created_at: string
}

export interface Invitation {
  id: string
  organization_id: string
  email: string
  role: OrgRole
  expires_at: string
  created_at: string
}

export type WorkspaceTokenScope = 'endpoints:read' | 'endpoints:write' | 'events:read' | 'events:write'

export interface WorkspaceApiToken {
  id: string
  workspace_id: string
  name: string
  scopes: WorkspaceTokenScope[]
  endpoint_ids: string[]
  created_by_user_id?: string | null
  last_used_at?: string | null
  revoked_at?: string | null
  created_at: string
}

export interface AuditEntry {
  id: string
  organization_id?: string | null
  workspace_id?: string | null
  actor_user_id?: string | null
  actor_email?: string | null
  action: string
  resource_type: string
  resource_id?: string | null
  reason?: string | null
  metadata?: Record<string, unknown>
  created_at: string
}

export type ReplayJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'

export interface ReplayJob {
  id: string
  endpoint_id: string
  requested_by_user_id?: string | null
  status: ReplayJobStatus
  total_events: number
  dispatched_count: number
  failed_count: number
  last_error?: string | null
  created_at: string
  started_at?: string | null
  finished_at?: string | null
}

export interface IPRule {
  id: string
  cidr: string
  action: 'allow' | 'block'
}

export type FeedbackCategory = 'bug' | 'feature_request' | 'improvement' | 'general'
export type FeedbackSeverity = 'low' | 'medium' | 'high' | 'critical'
export type FeedbackStatus = 'open' | 'under_review' | 'planned' | 'in_progress' | 'resolved' | 'closed'

export interface FeedbackItem {
  id: string
  category: FeedbackCategory
  title: string
  description: string
  severity: FeedbackSeverity
  status: FeedbackStatus
  user_id?: string | null
  user_email?: string | null
  contact_email: string
  device_id?: string
  metadata: Record<string, unknown>
  admin_notes: string
  created_at: string
  updated_at: string
}

export interface CreateFeedbackPayload {
  category: FeedbackCategory
  title: string
  description: string
  severity?: FeedbackSeverity
  contact_email?: string
  metadata?: Record<string, unknown>
}

export interface UpdateFeedbackPayload {
  status?: FeedbackStatus
  severity?: FeedbackSeverity
  admin_notes?: string
}

export interface FeedbackStats {
  total: number
  open: number
  bugs: number
  feature_requests: number
  improvements: number
  general: number
  resolved: number
}

export interface FeedbackListResponse {
  items: FeedbackItem[]
  total: number
  stats: FeedbackStats
  limit: number
  offset: number
}

