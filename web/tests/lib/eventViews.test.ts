import { describe, expect, it } from 'vitest'
import { attemptToAck, buildEventViews } from '@/lib/eventViews'
import type { EventAttempt, EventDetail, WebhookEvent } from '@/types'

const baseEvent: WebhookEvent = {
  id: 'e1',
  endpoint_id: 'ep1',
  method: 'POST',
  path: '/h/demo',
  headers: {},
  query_params: {},
  raw_body: '{"a":1}',
  received_at: '2026-01-01T00:00:00Z',
  forwarding_status: 'FORWARDED',
  attempt_count: 1,
}

describe('eventViews', () => {
  it('maps attempts to tunnel acks', () => {
    const attempt: EventAttempt = {
      id: 'a1',
      event_id: 'e1',
      endpoint_target: 'http://localhost:8000',
      response_status: 200,
      duration_ms: 12,
      attempted_at: '2026-01-01T00:00:01Z',
    }
    expect(attemptToAck(attempt)).toMatchObject({
      id: 'a1',
      status_code: 200,
      duration_ms: 12,
      endpoint_target: 'http://localhost:8000',
    })
  })

  it('attaches attempts only for selected detail', () => {
    const other: WebhookEvent = { ...baseEvent, id: 'e2' }
    const detail: EventDetail = {
      event: baseEvent,
      attempts: [
        {
          id: 'a1',
          event_id: 'e1',
          endpoint_target: 'http://localhost:8000',
          response_status: 201,
          duration_ms: 9,
          attempted_at: '2026-01-01T00:00:01Z',
        },
      ],
      timeline: [
        {
          id: 't1',
          event_id: 'e1',
          type: 'response',
          message: 'Local receiver responded',
          metadata: { status_code: 201, duration_ms: 9 },
          created_at: '2026-01-01T00:00:01Z',
        },
      ],
    }
    const views = buildEventViews([baseEvent, other], 'demo', detail)
    expect(views[0]?.acks).toHaveLength(1)
    expect(views[0]?.status_code).toBe(201)
    expect(views[0]?.timeline).toHaveLength(1)
    expect(views[1]?.acks).toHaveLength(0)
    expect(views[1]?.timeline).toHaveLength(0)
    expect(views[1]?.status_code).toBeNull()
  })
})
