export function isValidCIDR(value: string): boolean {
  const trimmed = value.trim()
  const match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/)
  if (!match) return false
  const octets = [match[1], match[2], match[3], match[4]].map(Number)
  if (octets.some((n) => n > 255)) return false
  const prefix = Number(match[5])
  return prefix >= 0 && prefix <= 32
}

export function formatBackoffPreview(
  initialSeconds: number,
  multiplier: number,
  maxAttempts: number,
): string {
  if (initialSeconds < 1 || multiplier < 1 || maxAttempts < 1) return '—'
  const parts: string[] = []
  let delay = initialSeconds
  const limit = Math.min(maxAttempts, 5)
  for (let i = 1; i <= limit; i++) {
    parts.push(`#${i}: ${delay}s`)
    delay = Math.round(delay * multiplier)
  }
  if (maxAttempts > limit) parts.push('…')
  return parts.join(' → ')
}
