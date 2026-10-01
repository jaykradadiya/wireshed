import { describe, expect, it } from 'vitest'
import {
  attemptCapHint,
  autoAttemptsExhausted,
  displayForwardStatus,
  forwardLooksFailed,
  INGEST_ACK_NOTE,
  INGEST_ACK_TAB_LABEL,
  ingestResponseBody,
  isInspectOnlyError,
  MAX_AUTO_FORWARD_ATTEMPTS,
  replayDisabledReason,
} from '@/lib/forwarding'

describe('forwarding helpers', () => {
  it('marks inspect-only errors', () => {
    expect(isInspectOnlyError('forward_to not set')).toBe(true)
    expect(isInspectOnlyError('forward_to not set (inspect-only)')).toBe(true)
    expect(isInspectOnlyError('connection refused')).toBe(false)
  })

  it('builds synthetic ingest ACK body', () => {
    const body = ingestResponseBody('evt-1')
    expect(JSON.parse(body)).toEqual({ event_id: 'evt-1', status: 'accepted' })
    expect(INGEST_ACK_TAB_LABEL).toBe('Ingest ACK')
    expect(INGEST_ACK_NOTE).toMatch(/ingest acknowledgment/i)
  })

  it('displays QUEUED with prior failure as FAILED', () => {
    expect(displayForwardStatus('QUEUED', 1, 'connection refused')).toBe('FAILED')
    expect(displayForwardStatus('QUEUED', 0, 'no bridge clients connected')).toBe('QUEUED')
    expect(displayForwardStatus('QUEUED', 1, 'forward_to not set')).toBe('QUEUED')
  })

  it('detects failed forward looks', () => {
    expect(forwardLooksFailed('FAILED', 2, 'err', null)).toBe(true)
    expect(forwardLooksFailed('FORWARDED', 1, null, 500)).toBe(true)
    expect(forwardLooksFailed('FORWARDED', 1, null, 200)).toBe(false)
  })

  it('surfaces attempt cap after auto max', () => {
    expect(MAX_AUTO_FORWARD_ATTEMPTS).toBe(2)
    expect(autoAttemptsExhausted(2, 'FAILED')).toBe(true)
    expect(autoAttemptsExhausted(1, 'FAILED')).toBe(false)
    expect(attemptCapHint(2, 'FAILED')).toMatch(/Replay/)
    expect(attemptCapHint(1, 'QUEUED')).toBeNull()
  })

  it('explains replay gate requirements', () => {
    expect(
      replayDisabledReason({
        connected: false,
        forwarding: false,
        hasForwardTo: false,
      }),
    ).toBe('Requires bridge connected, local forwarding on, forward_to set')
    expect(
      replayDisabledReason({
        connected: true,
        forwarding: true,
        hasForwardTo: true,
      }),
    ).toBe('Resend to forward location')
  })
})
