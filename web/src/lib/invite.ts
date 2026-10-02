export function inviteLink(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/#/invite/${token}`
}

export function parseInviteHash(hash: string): string | null {
  const m = hash.match(/#\/invite\/([a-fA-F0-9]+)/)
  return m?.[1] ?? null
}
