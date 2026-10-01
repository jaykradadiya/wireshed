import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIcon,
  DatabaseIcon,
  HardDriveIcon,
  RefreshCwIcon,
  ServerIcon,
  ShieldAlertIcon,
  UsersIcon,
  SlidersIcon,
  EyeIcon,
} from 'lucide-react'
import type { Endpoint, SystemMetrics, User } from '../../types'
import {
  getAdminConfig,
  getAdminEndpoints,
  getAdminMetrics,
  getAdminUsers,
  impersonateUser,
  patchAdminConfig,
} from '../../lib/api'
import { setAuthToken } from '../../lib/auth'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Props = {
  open: boolean
  onClose: () => void
  onImpersonateSuccess: () => void
}

export function AdminModal({ open, onClose, onImpersonateSuccess }: Props) {
  const [tab, setTab] = useState('metrics')
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [allEndpoints, setAllEndpoints] = useState<Endpoint[]>([])
  const [retentionHours, setRetentionHours] = useState('72')
  const [maxDBSizeMB, setMaxDBSizeMB] = useState('400')
  const [loading, setLoading] = useState(false)
  const [saveStatus, setSaveStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const usersByID = useMemo(() => new Map(users.map((user) => [user.id, user])), [users])

  async function loadData() {
    if (!open) return
    setLoading(true)
    setError(null)
    try {
      const [m, u, c, ep] = await Promise.all([
        getAdminMetrics().catch(() => null),
        getAdminUsers().then((res) => res.users).catch(() => []),
        getAdminConfig().then((res) => (res.configs || {}) as Record<string, unknown>).catch(() => ({} as Record<string, unknown>)),
        getAdminEndpoints().then((res) => res.endpoints).catch(() => []),
      ])
      if (m) setMetrics(m)
      setUsers(u)
      setAllEndpoints(ep)
      if (c.retention_hours != null) setRetentionHours(String(c.retention_hours))
      if (c.max_db_size_mb != null) setMaxDBSizeMB(String(c.max_db_size_mb))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      void loadData()
    }
  }, [open])

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault()
    setSaveStatus(null)
    try {
      await patchAdminConfig({
        retention_hours: parseInt(retentionHours, 10) || 72,
        max_db_size_mb: parseInt(maxDBSizeMB, 10) || 400,
      })
      setSaveStatus('Configuration updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update config')
    }
  }

  async function handleImpersonate(targetUserId: string) {
    try {
      const res = await impersonateUser(targetUserId)
      setAuthToken(res.token, true)
      onClose()
      onImpersonateSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impersonation failed')
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ShieldAlertIcon className="size-5 text-amber-500" />
              Super Admin Console & Governance
            </DialogTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCwIcon className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
          <DialogDescription>
            System observability, database threshold governance, and tenant impersonation.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-md bg-destructive/15 p-2.5 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        <Tabs value={tab} onValueChange={setTab} className="pt-2">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="metrics" className="gap-1.5 text-xs">
              <ActivityIcon className="size-3.5" /> Metrics
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-1.5 text-xs">
              <UsersIcon className="size-3.5" /> Users
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-1.5 text-xs">
              <SlidersIcon className="size-3.5" /> Retention
            </TabsTrigger>
            <TabsTrigger value="endpoints" className="gap-1.5 text-xs">
              <ServerIcon className="size-3.5" /> All Endpoints
            </TabsTrigger>
          </TabsList>

          <TabsContent value="metrics" className="space-y-3 pt-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="flex items-center gap-1 text-[11px]">
                    <DatabaseIcon className="size-3 text-muted-foreground" /> DB Size
                  </CardDescription>
                  <CardTitle className="text-lg font-bold text-foreground">
                    {metrics?.database_size_pretty ?? '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  PostgreSQL 16
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="flex items-center gap-1 text-[11px]">
                    <ActivityIcon className="size-3 text-muted-foreground" /> Total Events
                  </CardDescription>
                  <CardTitle className="text-lg font-bold text-foreground">
                    {metrics?.total_events ?? '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  Stored Webhooks
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="flex items-center gap-1 text-[11px]">
                    <ServerIcon className="size-3 text-muted-foreground" /> Endpoints
                  </CardDescription>
                  <CardTitle className="text-lg font-bold text-foreground">
                    {metrics?.total_endpoints ?? '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  Active Slugs
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="flex items-center gap-1 text-[11px]">
                    <UsersIcon className="size-3 text-muted-foreground" /> Total Users
                  </CardDescription>
                  <CardTitle className="text-lg font-bold text-foreground">
                    {metrics?.total_users ?? '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  Registered Accounts
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="text-[11px]">Go Runtime Heap</CardDescription>
                  <CardTitle className="text-base font-semibold text-foreground">
                    {metrics ? `${Math.round(metrics.heap_alloc_bytes / (1024 * 1024))} MB` : '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  RAM Budget: 512 MB
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="text-[11px]">Goroutines</CardDescription>
                  <CardTitle className="text-base font-semibold text-foreground">
                    {metrics?.num_goroutines ?? '—'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  Active Concurrency
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1">
                  <CardDescription className="text-[11px]">WebSocket Connections</CardDescription>
                  <CardTitle className="text-base font-semibold text-foreground">
                    {metrics?.active_ws_connections ?? 0}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
                  Live Bridge Clients
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="users" className="pt-2">
            <div className="rounded-lg border border-border">
              <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Registered Users ({users.length})
              </div>
              <div className="divide-y divide-border">
                {users.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">No registered users yet.</div>
                ) : (
                  users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between p-3 text-xs">
                      <div>
                        <div className="font-medium text-foreground">{u.email}</div>
                        <div className="text-[11px] text-muted-foreground">
                          ID: <span className="font-mono">{u.id}</span> · Joined{' '}
                          {new Date(u.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={u.role === 'super_admin' ? 'default' : 'secondary'} className="capitalize">
                          {u.role === 'super_admin' ? 'Super Admin' : u.role}
                        </Badge>
                        {u.role !== 'super_admin' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleImpersonate(u.id)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <EyeIcon className="size-3" /> Impersonate
                          </Button>
                        ) : (
                          <span className="text-[11px] italic text-muted-foreground px-1">Primary Admin</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="config" className="space-y-4 pt-2">
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="rounded-lg border border-border p-4 space-y-3">
                <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <HardDriveIcon className="size-4 text-primary" />
                  Dynamic Retention & Storage Rules
                </div>
                <div className="text-xs text-muted-foreground">
                  Events are pruned automatically by age and when database size breaches limits.
                </div>

                {saveStatus ? (
                  <div className="rounded bg-emerald-500/10 p-2 text-xs text-emerald-600 dark:text-emerald-400">
                    {saveStatus}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                  <div className="space-y-1">
                    <Label htmlFor="retention-hours">Retention Age (Hours)</Label>
                    <Input
                      id="retention-hours"
                      type="number"
                      min={1}
                      max={720}
                      value={retentionHours}
                      onChange={(e) => setRetentionHours(e.target.value)}
                    />
                    <div className="text-[11px] text-muted-foreground">Default: 72 hours.</div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="max-db-size">Max DB Size Threshold (MB)</Label>
                    <Input
                      id="max-db-size"
                      type="number"
                      min={50}
                      max={5000}
                      value={maxDBSizeMB}
                      onChange={(e) => setMaxDBSizeMB(e.target.value)}
                    />
                    <div className="text-[11px] text-muted-foreground">
                      Emergency prune deletes oldest events when exceeded.
                    </div>
                  </div>
                </div>

                <Button type="submit" size="sm" className="mt-2">
                  Save Governance Rules
                </Button>
              </div>
            </form>
          </TabsContent>

          <TabsContent value="endpoints" className="pt-2">
            <div className="rounded-lg border border-border">
              <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                All Platform Endpoints ({allEndpoints.length})
              </div>
              <div className="divide-y divide-border max-h-72 overflow-y-auto">
                {allEndpoints.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">No endpoints found.</div>
                ) : (
                  allEndpoints.map((ep) => (
                    <div key={ep.id} className="flex items-center justify-between p-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-foreground">{ep.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">/h/{ep.slug}</div>
                        <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                          <div>
                            Created by:{' '}
                            <span className="font-medium text-foreground">
                              {ep.user_id
                                ? usersByID.get(ep.user_id)?.email ?? `Unknown user (${ep.user_id})`
                                : 'Anonymous'}
                            </span>
                          </div>
                          <div className="font-mono break-all">Device ID: {ep.device_id || 'Not available'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={ep.visibility === 'private' ? 'destructive' : 'outline'}>
                          {ep.visibility ?? 'public'}
                        </Badge>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {ep.user_id ? 'User' : 'Anonymous'}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
