export function contentTypeLabel(contentType: string | undefined): string {
  const trimmed = contentType?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : '—'
}

export function methodBadgeClass(method: string): string {
  const upper = method.toUpperCase()
  switch (upper) {
    case 'POST':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
    case 'GET':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400'
    case 'PUT':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
    case 'PATCH':
      return 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400'
    case 'DELETE':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
}

export function statusBadgeClass(
  status: number | null,
  fallbackTone?: 'ok' | 'warn' | 'fail' | 'muted',
): string {
  if (status !== null) {
    if (status >= 500) {
      return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
    }
    if (status >= 400) {
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
    }
    if (status >= 300) {
      return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400'
    }
    if (status >= 200) {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
    }
    return 'border-border bg-muted text-muted-foreground'
  }
  switch (fallbackTone) {
    case 'ok':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
    case 'warn':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
    case 'fail':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
    default:
      return 'border-border bg-muted text-muted-foreground'
  }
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
