import { useCallback, useEffect, useState } from 'react'
import type { Endpoint, EndpointStats, Organization, SystemMetrics, User } from '../types'
import {
  getAdminConfig,
  getAdminEndpoints,
  getAdminMetrics,
  getAdminOrganizations,
  getAdminUsers,
  patchAdminConfig,
  triggerAdminPrune,
  type PruneResult,
} from '../lib/api'

export function useAdminConsole(open: boolean) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [allEndpoints, setAllEndpoints] = useState<Endpoint[]>([])
  const [totalAnalytics, setTotalAnalytics] = useState<EndpointStats | null>(null)
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [retentionHours, setRetentionHours] = useState('72')
  const [maxDBSizeMB, setMaxDBSizeMB] = useState('400')
  const [maxEventsPerEndpoint, setMaxEventsPerEndpoint] = useState('100')
  const [loading, setLoading] = useState(false)
  const [pruning, setPruning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<string | null>(null)
  const [pruneResult, setPruneResult] = useState<PruneResult | null>(null)

  const loadData = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError(null)
    try {
      const [m, u, c, epRes, orgs] = await Promise.all([
        getAdminMetrics().catch(() => null),
        getAdminUsers()
          .then((res) => res.users)
          .catch(() => []),
        getAdminConfig()
          .then((res) => (res.configs || {}) as Record<string, unknown>)
          .catch(() => ({}) as Record<string, unknown>),
        getAdminEndpoints().catch((): { endpoints: Endpoint[]; total_analytics?: EndpointStats } => ({ endpoints: [] })),
        getAdminOrganizations()
          .then((res) => res.organizations)
          .catch(() => []),
      ])
      if (m) setMetrics(m)
      setUsers(u)
      setAllEndpoints(epRes.endpoints || [])
      if (epRes.total_analytics) setTotalAnalytics(epRes.total_analytics)
      setOrganizations(orgs)
      if (c.retention_hours != null) setRetentionHours(String(c.retention_hours))
      if (c.max_db_size_mb != null) setMaxDBSizeMB(String(c.max_db_size_mb))
      if (c.max_events_per_endpoint != null) setMaxEventsPerEndpoint(String(c.max_events_per_endpoint))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data')
    } finally {
      setLoading(false)
    }
  }, [open])

  useEffect(() => {
    if (open) void loadData()
  }, [open, loadData])

  async function saveConfig() {
    setSaveStatus(null)
    await patchAdminConfig({
      retention_hours: parseInt(retentionHours, 10) || 72,
      max_db_size_mb: parseInt(maxDBSizeMB, 10) || 400,
      max_events_per_endpoint: parseInt(maxEventsPerEndpoint, 10) || 100,
    })
    setSaveStatus('Configuration updated successfully.')
  }

  async function triggerPrune(options?: { async?: boolean; limit?: number }) {
    setPruning(true)
    setError(null)
    try {
      const res = await triggerAdminPrune(options)
      setPruneResult(res)
      await loadData()
      return res
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger prune')
      throw err
    } finally {
      setPruning(false)
    }
  }

  return {
    metrics,
    users,
    allEndpoints,
    totalAnalytics,
    organizations,
    retentionHours,
    setRetentionHours,
    maxDBSizeMB,
    setMaxDBSizeMB,
    maxEventsPerEndpoint,
    setMaxEventsPerEndpoint,
    loading,
    pruning,
    error,
    setError,
    saveStatus,
    pruneResult,
    loadData,
    saveConfig,
    triggerPrune,
  }
}
