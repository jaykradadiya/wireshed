import { describe, expect, it } from 'vitest'
import { byteSize, formatBytes } from '@/lib/bytes'
import { formatRelativeTime } from '@/lib/relativeTime'

describe('bytes', () => {
  it('counts utf-8 bytes', () => {
    expect(byteSize('abc')).toBe(3)
    expect(byteSize('ü')).toBe(2)
  })

  it('formats sizes', () => {
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(2048)).toBe('2.0 kB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB')
  })
})

describe('relativeTime', () => {
  const now = Date.parse('2026-01-01T00:01:00Z')

  it('formats buckets', () => {
    expect(formatRelativeTime('2026-01-01T00:00:58Z', now)).toBe('just now')
    expect(formatRelativeTime('2026-01-01T00:00:30Z', now)).toBe('30s ago')
    expect(formatRelativeTime('2026-01-01T00:00:00Z', now)).toBe('1m ago')
    expect(formatRelativeTime('2025-12-31T22:01:00Z', now)).toBe('2h ago')
    expect(formatRelativeTime('2025-12-30T00:01:00Z', now)).toBe('2d ago')
  })
})
