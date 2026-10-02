import { useCallback, useEffect, useState } from 'react'
import type { Endpoint, Organization, SystemMetrics, User } from '../types'
import {
  getAdminConfig,
  getAdminEndpoints,
  getAdminMetrics,
  getAdminOrganizations,
  getAdminUsers,
  patchAdminConfig,
} from '../lib/api'

export function useAdminConsole(open: boolean) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [allEndpoints, setAllEndpoints] = useState<Endpoint[]>([])
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [retentionHours, setRetentionHours] = useState('72')
  const [maxDBSizeMB, setMaxDBSizeMB] = useState('400')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError(null)
    try {
      const [m, u, c, ep, orgs] = await Promise.all([
        getAdminMetrics().catch(() => null),
        getAdminUsers()
          .then((res) => res.users)
          .catch(() => []),
        getAdminConfig()
          .then((res) => (res.configs || {}) as Record<string, unknown>)
          .catch(() => ({}) as Record<string, unknown>),
        getAdminEndpoints()
          .then((res) => res.endpoints)
          .catch(() => []),
        getAdminOrganizations()
          .then((res) => res.organizations)
          .catch(() => []),
      ])
      if (m) setMetrics(m)
      setUsers(u)
      setAllEndpoints(ep)
      setOrganizations(orgs)
      if (c.retention_hours != null) setRetentionHours(String(c.retention_hours))
      if (c.max_db_size_mb != null) setMaxDBSizeMB(String(c.max_db_size_mb))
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
    })
    setSaveStatus('Configuration updated successfully.')
  }

  return {
    metrics,
    users,
    allEndpoints,
    organizations,
    retentionHours,
    setRetentionHours,
    maxDBSizeMB,
    setMaxDBSizeMB,
    loading,
    error,
    setError,
    saveStatus,
    loadData,
    saveConfig,
  }
}
