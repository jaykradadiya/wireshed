import type { ForwardingStatus } from '../types'

export const INGEST_STATUS_CODE = 202
export const MAX_AUTO_FORWARD_ATTEMPTS = 2

export const INGEST_ACK_TAB_LABEL = 'Ingest ACK'
export const INGEST_ACK_NOTE =
  'Synthetic WireShed ingest acknowledgment (HTTP 202). Upstream localhost response is under Delivery.'

export function isInspectOnlyError(error: string | null | undefined): boolean {
  if (!error) return false
  return (
    error === 'forward_to not set' ||
    error.startsWith('forward_to not set')
  )
}

export function ingestResponseBody(eventId: string): string {
  return JSON.stringify({ event_id: eventId, status: 'accepted' }, null, 2)
}

export function ingestResponseHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
  }
}

export function displayForwardStatus(
  status: ForwardingStatus,
  attemptCount: number,
  lastError: string | null | undefined,
): ForwardingStatus {
  if (status === 'QUEUED' && attemptCount > 0 && lastError && !isInspectOnlyError(lastError)) {
    return 'FAILED'
  }
  return status
}

export function forwardLooksFailed(
  status: ForwardingStatus,
  attemptCount: number,
  lastError: string | null | undefined,
  upstreamStatus: number | null,
): boolean {
  if (status === 'FAILED') return true
  if (upstreamStatus !== null && upstreamStatus >= 400) return true
  if (status === 'QUEUED' && attemptCount > 0 && lastError && !isInspectOnlyError(lastError)) {
    return true
  }
  return false
}

export function autoAttemptsExhausted(attemptCount: number, status: ForwardingStatus): boolean {
  return attemptCount >= MAX_AUTO_FORWARD_ATTEMPTS && (status === 'FAILED' || status === 'QUEUED')
}

export function attemptCapHint(attemptCount: number, status: ForwardingStatus): string | null {
  if (!autoAttemptsExhausted(attemptCount, status)) return null
  return `Automatic forwards stop after ${MAX_AUTO_FORWARD_ATTEMPTS} attempts. Use Replay to try again.`
}

export function replayDisabledReason(opts: {
  connected: boolean
  forwarding: boolean
  hasForwardTo: boolean
}): string {
  const missing: string[] = []
  if (!opts.connected) missing.push('bridge connected')
  if (!opts.forwarding) missing.push('local forwarding on')
  if (!opts.hasForwardTo) missing.push('forward_to set')
  if (missing.length === 0) return 'Resend to forward location'
  return `Requires ${missing.join(', ')}`
}
