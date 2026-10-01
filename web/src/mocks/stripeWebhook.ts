import type { TunnelAck, WebhookEvent, WebhookEventView } from '../types'

function stripeEvent(): WebhookEventView {
  const eventId = 'evt_stripe_01JMOCKSTRIPE0001'
  const rawBody = JSON.stringify({
    id: 'evt_1PqMockStripeCharge',
    object: 'event',
    api_version: '2024-06-20',
    created: 1727761338,
    type: 'charge.succeeded',
    data: {
      object: {
        id: 'ch_3PqMock0000000001',
        object: 'charge',
        amount: 2500,
        currency: 'usd',
        paid: true,
        status: 'succeeded',
        customer: 'cus_MockCustomer01',
        description: 'WireShed test charge',
        receipt_email: 'customer@example.com',
      },
    },
  })

  const event: WebhookEvent = {
    id: eventId,
    endpoint_id: 'ep_stripe_01',
    method: 'POST',
    path: '/h/stripe',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Stripe/1.0 (+https://stripe.com/docs/webhooks)',
      'Stripe-Signature':
        't=1727761338,v1=a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef',
      'X-Forwarded-For': '54.187.174.169',
    },
    query_params: {},
    raw_body: rawBody,
    content_type: 'application/json',
    ip_address: '54.187.174.169',
    received_at: '2026-10-01T05:42:18.412Z',
    forwarding_status: 'FORWARDED',
    forwarded_at: '2026-10-01T05:42:18.428Z',
    attempt_count: 1,
    last_error: null,
  }

  const ack: TunnelAck = {
    id: 'ack_stripe_01',
    event_id: eventId,
    endpoint_target: 'http://127.0.0.1:3000/webhooks/stripe',
    status_code: 200,
    duration_ms: 12,
    attempted_at: '2026-10-01T05:42:18.424Z',
    error: null,
    response_body: '{"ok":true}',
  }

  return {
    event,
    endpoint_slug: 'stripe',
    status_code: 200,
    acks: [ack],
  }
}

function githubEvent(): WebhookEventView {
  const eventId = 'evt_github_01JMOCKGITHUB0001'
  const rawBody = JSON.stringify({
    action: 'opened',
    number: 42,
    pull_request: {
      id: 1,
      title: 'Add webhook handler',
      state: 'open',
      html_url: 'https://github.com/example/repo/pull/42',
    },
    repository: { full_name: 'example/repo' },
  })

  const event: WebhookEvent = {
    id: eventId,
    endpoint_id: 'ep_github_01',
    method: 'POST',
    path: '/h/github',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'GitHub-Hookshot/abc123',
      'X-GitHub-Event': 'pull_request',
      'X-Hub-Signature-256': 'sha256=deadbeef',
    },
    query_params: {},
    raw_body: rawBody,
    content_type: 'application/json',
    ip_address: '140.82.115.4',
    received_at: '2026-10-01T06:10:02.100Z',
    forwarding_status: 'FORWARDED',
    forwarded_at: '2026-10-01T06:10:02.140Z',
    attempt_count: 1,
    last_error: null,
  }

  const ack: TunnelAck = {
    id: 'ack_github_01',
    event_id: eventId,
    endpoint_target: 'http://127.0.0.1:3000/webhooks/github',
    status_code: 200,
    duration_ms: 18,
    attempted_at: '2026-10-01T06:10:02.120Z',
    error: null,
    response_body: '{"received":true}',
  }

  return {
    event,
    endpoint_slug: 'github',
    status_code: 200,
    acks: [ack],
  }
}

export const mockStripeWebhookView = stripeEvent()
export const mockLiveEvents: readonly WebhookEventView[] = [mockStripeWebhookView]

export function initialEventsByEndpoint(): Record<string, WebhookEventView[]> {
  return {
    ep_stripe_01: [stripeEvent()],
    ep_github_01: [githubEvent()],
  }
}

export function createTestEventView(input: {
  endpointId: string
  slug: string
}): WebhookEventView {
  const eventId = `evt_test_${Date.now().toString(36)}`
  const receivedAt = new Date().toISOString()
  const rawBody = JSON.stringify({
    ok: true,
    source: 'wireshed-send-test',
    endpoint: input.slug,
    at: receivedAt,
  })

  const event: WebhookEvent = {
    id: eventId,
    endpoint_id: input.endpointId,
    method: 'POST',
    path: `/h/${input.slug}`,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'WireShed/SendTest',
    },
    query_params: {},
    raw_body: rawBody,
    content_type: 'application/json',
    ip_address: '127.0.0.1',
    received_at: receivedAt,
    forwarding_status: 'RECEIVED',
    forwarded_at: null,
    attempt_count: 0,
    last_error: null,
  }

  return {
    event,
    endpoint_slug: input.slug,
    status_code: null,
    acks: [],
  }
}

export function withReplayAck(
  view: WebhookEventView,
  forwardTo: string,
): WebhookEventView {
  const attemptedAt = new Date().toISOString()
  const ack: TunnelAck = {
    id: `ack_replay_${Date.now().toString(36)}`,
    event_id: view.event.id,
    endpoint_target: forwardTo,
    status_code: 200,
    duration_ms: 8,
    attempted_at: attemptedAt,
    error: null,
    response_body: '{"replayed":true}',
  }

  return {
    ...view,
    status_code: 200,
    acks: [ack, ...view.acks],
    event: {
      ...view.event,
      forwarding_status: 'FORWARDED',
      forwarded_at: attemptedAt,
      attempt_count: view.event.attempt_count + 1,
      last_error: null,
    },
  }
}
