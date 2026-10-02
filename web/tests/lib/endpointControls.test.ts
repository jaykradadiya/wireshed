import { describe, expect, it } from 'vitest'
import { formatBackoffPreview, isValidCIDR } from '@/lib/endpointControls'

describe('endpointControls', () => {
  it('validates CIDR strings', () => {
    expect(isValidCIDR('10.0.0.0/8')).toBe(true)
    expect(isValidCIDR('192.168.1.1/32')).toBe(true)
    expect(isValidCIDR('10.0.0.0')).toBe(false)
    expect(isValidCIDR('10.0.0.256/8')).toBe(false)
    expect(isValidCIDR('10.0.0.0/33')).toBe(false)
  })

  it('formats backoff preview', () => {
    expect(formatBackoffPreview(30, 2, 4)).toBe('#1: 30s → #2: 60s → #3: 120s → #4: 240s')
    expect(formatBackoffPreview(0, 2, 3)).toBe('—')
  })
})
