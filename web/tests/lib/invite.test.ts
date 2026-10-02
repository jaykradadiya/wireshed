import { describe, expect, it } from 'vitest'
import { inviteLink, parseInviteHash } from '@/lib/invite'

describe('invite', () => {
  it('builds a hash invite link', () => {
    expect(inviteLink('abc123')).toMatch(/\/#\/invite\/abc123$/)
  })

  it('parses invite token from hash', () => {
    expect(parseInviteHash('#/invite/deadbeef')).toBe('deadbeef')
    expect(parseInviteHash('#/e/slug')).toBeNull()
    expect(parseInviteHash('')).toBeNull()
  })
})
