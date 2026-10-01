import type { ForwardingStatus } from '../types'

export const INGEST_STATUS_CODE = 202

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
