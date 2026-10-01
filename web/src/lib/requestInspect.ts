export function contentTypeLabel(contentType: string | undefined): string {
  const trimmed = contentType?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : '—'
}

export function queryParamEntries(
  queryParams: Record<string, string> | string | undefined,
): Record<string, string> {
  if (!queryParams) return {}
  if (typeof queryParams === 'string') {
    try {
      const parsed: unknown = JSON.parse(queryParams)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const out: Record<string, string> = {}
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          out[k] = typeof v === 'string' ? v : String(v)
        }
        return out
      }
    } catch {
      return {}
    }
    return {}
  }
  return queryParams
}
