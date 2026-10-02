import {
  ActivityIcon,
  ArrowUpRightIcon,
  Building2Icon,
  CheckCircle2Icon,
  CpuIcon,
  DatabaseIcon,
  RadioIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldCheckIcon,
  SlidersIcon,
  UsersIcon,
} from 'lucide-react'
import type { SystemMetrics } from '../../../types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

type Props = {
  metrics: SystemMetrics | null
  maxDBSizeMB?: string
  onNavigateTab?: (tab: string) => void
}

export function MetricsTab({ metrics, maxDBSizeMB = '400', onNavigateTab }: Props) {
  const dbSizeBytes = metrics?.database_size_bytes ?? 0
  const maxBytes = (parseInt(maxDBSizeMB, 10) || 400) * 1024 * 1024
  const dbPercentage = Math.min(100, Math.round((dbSizeBytes / (maxBytes || 1)) * 100))
  const heapMB = metrics ? Math.round(metrics.heap_alloc_bytes / (1024 * 1024)) : 0
  const heapPercentage = Math.min(100, Math.round((heapMB / 512) * 100))

  return (
    <div className="space-y-6">
      {/* Top Health Status Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-4">
        <div className="flex items-center gap-3">
          <div className="relative flex size-10 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <ShieldCheckIcon className="size-5" />
            <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <span>All WireShed Fleet Services Operational</span>
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px]">
                Active
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Go runtime, PostgreSQL 16 database, real-time WebSocket multiplexer, and tenant governance are nominal.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-center">
          <Badge variant="secondary" className="font-mono text-xs">
            PostgreSQL 16
          </Badge>
          <Badge variant="secondary" className="font-mono text-xs">
            Go 1.22 Runtime
          </Badge>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Database Size Card */}
        <Card className="relative overflow-hidden border-border/80 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                <DatabaseIcon className="size-3.5 text-indigo-500" /> Database Footprint
              </CardDescription>
              <Badge variant="outline" className="font-mono text-[10px]">
                Cap: {maxDBSizeMB} MB
              </Badge>
            </div>
            <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {metrics?.database_size_pretty ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-2">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Used of {maxDBSizeMB} MB threshold</span>
              <span className="font-semibold text-foreground">{dbPercentage}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full transition-all duration-500 ${
                  dbPercentage > 85 ? 'bg-rose-500' : dbPercentage > 70 ? 'bg-amber-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.max(4, dbPercentage)}%` }}
              />
            </div>
            <p className="text-[10px] text-muted-foreground">
              {dbPercentage > 85
                ? '⚠️ Approaching emergency prune limit'
                : 'Storage within safe operational margin'}
            </p>
          </CardContent>
        </Card>

        {/* Total Events */}
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                <ActivityIcon className="size-3.5 text-emerald-500" /> Stored Webhooks
              </CardDescription>
              <span className="inline-flex size-2 rounded-full bg-emerald-500" />
            </div>
            <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {metrics ? metrics.total_events.toLocaleString() : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-muted-foreground">Total webhook payloads persisted</p>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Across all tenant organizations and workspaces
            </p>
          </CardContent>
        </Card>

        {/* Total Endpoints */}
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                <ServerIcon className="size-3.5 text-amber-500" /> Active Endpoints
              </CardDescription>
              <Button
                variant="ghost"
                size="icon"
                className="size-5 -mr-1"
                onClick={() => onNavigateTab?.('endpoints')}
              >
                <ArrowUpRightIcon className="size-3 text-muted-foreground" />
              </Button>
            </div>
            <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {metrics ? metrics.total_endpoints.toLocaleString() : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-muted-foreground">Active webhook ingress slugs</p>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Public and private forwarding relays
            </p>
          </CardContent>
        </Card>

        {/* Total Users */}
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                <UsersIcon className="size-3.5 text-blue-500" /> Registered Accounts
              </CardDescription>
              <Button
                variant="ghost"
                size="icon"
                className="size-5 -mr-1"
                onClick={() => onNavigateTab?.('users')}
              >
                <ArrowUpRightIcon className="size-3 text-muted-foreground" />
              </Button>
            </div>
            <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {metrics ? metrics.total_users.toLocaleString() : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-muted-foreground">Tenant developers & super admins</p>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Account-based authentication enabled
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Runtime Concurrency & Memory */}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
          <CpuIcon className="size-4 text-primary" />
          Go Runtime Observability & Concurrency
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="border-border/80">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs font-medium">Heap Memory Allocated</CardDescription>
              <CardTitle className="text-xl font-bold text-foreground">
                {heapMB} MB
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Memory budget (512 MB)</span>
                <span className="font-medium text-foreground">{heapPercentage}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${Math.max(4, heapPercentage)}%` }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground">Garbage collection cycle nominal</p>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs font-medium">Active Goroutines</CardDescription>
              <CardTitle className="text-xl font-bold text-foreground">
                {metrics?.num_goroutines ?? '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2Icon className="size-3.5" />
                <span>Optimal concurrency pool</span>
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                Webhook ingestion workers, cron pruners & bridge handlers
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="p-4 pb-2">
              <CardDescription className="text-xs font-medium">WebSocket Bridge Connections</CardDescription>
              <CardTitle className="text-xl font-bold text-foreground flex items-center gap-2">
                <span>{metrics?.active_ws_connections ?? 0}</span>
                <RadioIcon className="size-4 text-emerald-500 animate-pulse" />
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-xs text-muted-foreground">
                Live tunnel listeners currently streaming
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                CLI tunnels and developer browser sessions
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Action Navigation Grid */}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3">Quick Administrative Jump</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateTab?.('organizations')}
            className="flex items-start gap-3 rounded-lg border border-border/80 bg-card p-3.5 text-left transition hover:border-primary/40 hover:bg-muted/40 cursor-pointer"
          >
            <Building2Icon className="size-5 text-primary shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-foreground">Manage Organizations</div>
              <div className="text-[11px] text-muted-foreground">
                Inspect multi-tenant accounts, workspaces and disable/restore status.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('endpoints')}
            className="flex items-start gap-3 rounded-lg border border-border/80 bg-card p-3.5 text-left transition hover:border-primary/40 hover:bg-muted/40 cursor-pointer"
          >
            <ServerIcon className="size-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-foreground">Global Endpoint Fleet</div>
              <div className="text-[11px] text-muted-foreground">
                Audit public/private ingress endpoints, device ownership, and slugs.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('config')}
            className="flex items-start gap-3 rounded-lg border border-border/80 bg-card p-3.5 text-left transition hover:border-primary/40 hover:bg-muted/40 cursor-pointer"
          >
            <SlidersIcon className="size-5 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-foreground">Retention & Storage Rules</div>
              <div className="text-[11px] text-muted-foreground">
                Configure auto-prune retention age and database disk thresholds.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('audit')}
            className="flex items-start gap-3 rounded-lg border border-border/80 bg-card p-3.5 text-left transition hover:border-primary/40 hover:bg-muted/40 cursor-pointer"
          >
            <ScrollTextIcon className="size-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-foreground">Forensic Audit Trail</div>
              <div className="text-[11px] text-muted-foreground">
                Examine administrative mutations, user actions and security records.
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}
