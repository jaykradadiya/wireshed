import type { EventAttempt, EventDetail, TunnelAck, WebhookEvent, WebhookEventView } from '../types'

export function attemptToAck(attempt: EventAttempt): TunnelAck {
  return {
    id: attempt.id,
    event_id: attempt.event_id,
    endpoint_target: attempt.endpoint_target,
    status_code: attempt.response_status ?? null,
    duration_ms: attempt.duration_ms,
    attempted_at: attempt.attempted_at,
    error: attempt.error,
    response_body: attempt.response_body,
    response_headers: attempt.response_headers,
  }
}

export function buildEventViews(
  events: readonly WebhookEvent[],
  endpointSlug: string,
  detail: EventDetail | null,
): readonly WebhookEventView[] {
  return events.map((event) => {
    const isSelected = detail?.event.id === event.id
    const resolved = isSelected ? detail.event : event
    const acks = isSelected ? detail.attempts.map(attemptToAck) : []
    const lastAck = acks.length > 0 ? acks[acks.length - 1] : null
    return {
      event: {
        ...resolved,
        raw_body:
          resolved.raw_body ||
          (resolved.body != null
            ? typeof resolved.body === 'string'
              ? resolved.body
              : JSON.stringify(resolved.body)
            : event.raw_body),
      },
      endpoint_slug: endpointSlug,
      status_code: lastAck?.status_code ?? null,
      acks,
      timeline: isSelected ? detail.timeline : [],
    }
  })
}
