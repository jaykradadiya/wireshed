import useSWR from 'swr'
import { listAuditLog, type AuditLogFilter } from '../lib/api'

export function useAuditLog(orgId: string | null, filter?: AuditLogFilter) {
  const filterKey = filter ? JSON.stringify(filter) : ''
  const { data, error, isLoading, mutate } = useSWR(
    orgId ? ['audit-log', orgId, filterKey] : null,
    () => listAuditLog(orgId as string, filter),
    { revalidateOnFocus: true },
  )

  return {
    entries: data?.entries ?? [],
    total: data?.total ?? 0,
    limit: data?.limit ?? 50,
    offset: data?.offset ?? 0,
    error,
    isLoading,
    mutate,
  }
}
