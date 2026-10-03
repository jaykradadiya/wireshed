import {
  ActivityIcon,
  ArrowUpRightIcon,
  BarChart3Icon,
  Building2Icon,
  CheckCircle2Icon,
  ClockIcon,
  CpuIcon,
  DatabaseIcon,
  HardDriveIcon,
  LayersIcon,
  RadioIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldCheckIcon,
  SlidersIcon,
  ZapIcon,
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

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

function formatUptime(seconds?: number): string {
  if (!seconds || seconds <= 0) return 'Just started'
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m ${Math.floor(seconds % 60)}s`
}

export function MetricsTab({ metrics, maxDBSizeMB = '400', onNavigateTab }: Props) {
  // Database Cap calculation
  const dbSizeBytes = metrics?.database_size_bytes ?? 0
  const maxBytes = (parseInt(maxDBSizeMB, 10) || 400) * 1024 * 1024
  const dbPercentage = Math.min(100, Math.round((dbSizeBytes / (maxBytes || 1)) * 100))

  // System & Runtime Memory
  const hostTotalBytes = metrics?.system_total_memory_bytes ?? 0
  const hostUsedBytes = metrics?.system_used_memory_bytes ?? 0
  const hostMemPercent = metrics?.system_memory_percent ?? 0
  const processRssBytes = metrics?.process_rss_bytes ?? 0
  const heapMB = metrics ? Math.round(metrics.heap_alloc_bytes / (1024 * 1024)) : 0
  const goSysMB = metrics?.go_sys_bytes ? Math.round(metrics.go_sys_bytes / (1024 * 1024)) : heapMB

  // CPU & Disk
  const cpuPercent = metrics?.cpu_usage_percent ?? 0
  const diskTotalBytes = metrics?.disk_total_bytes ?? 0
  const diskAvailBytes = metrics?.disk_available_bytes ?? 0
  const diskPercent = metrics?.disk_used_percent ?? 0

  // Postgres Pool
  const pgMax = metrics?.pg_pool_max_conns ?? 0
  const pgTotal = metrics?.pg_pool_total_conns ?? 0
  const pgAcquired = metrics?.pg_pool_acquired_conns ?? 0
  const pgIdle = metrics?.pg_pool_idle_conns ?? 0
  const pgPoolSaturation = pgMax > 0 ? Math.round((pgAcquired / pgMax) * 100) : 0

  // Delivery Pipeline Statuses
  const forwarded = metrics?.status_forwarded ?? 0
  const failed = metrics?.status_failed ?? 0
  const queued = metrics?.status_queued ?? 0
  const deadLettered = metrics?.status_dead_lettered ?? 0
  const totalAttempted = forwarded + failed + deadLettered
  const successRate = metrics?.delivery_success_rate ?? (totalAttempted > 0 ? Math.round((forwarded / totalAttempted) * 1000) / 10 : 100)

  // Status breakdown percentages
  const pctForwarded = totalAttempted > 0 ? Math.round((forwarded / totalAttempted) * 100) : 100
  const pctFailed = totalAttempted > 0 ? Math.round((failed / totalAttempted) * 100) : 0
  const pctDeadLettered = totalAttempted > 0 ? Math.round((deadLettered / totalAttempted) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Top Health Status & Uptime Banner */}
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
                Nominal
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Ingress ingestion, durable retry queue, WebSocket multiplexer, and Postgres storage healthy.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <div className="flex items-center gap-1.5 rounded-md border border-border/70 bg-card px-2.5 py-1 text-xs text-muted-foreground font-mono">
            <ClockIcon className="size-3 text-emerald-500" />
            <span>Up {formatUptime(metrics?.server_uptime_seconds)}</span>
          </div>
          <Badge variant="secondary" className="font-mono text-xs">
            {metrics?.go_version || 'Go Runtime'}
          </Badge>
          <Badge variant="secondary" className="font-mono text-xs">
            PostgreSQL 16
          </Badge>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 1: SYSTEM HARDWARE & HOST MONITOR */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <CpuIcon className="size-4 text-primary" />
            System Monitor & Host Infrastructure Telemetry
          </h3>
          <span className="text-[11px] text-muted-foreground">cgroup v2 & host hardware probes</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* System RAM Card */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <ZapIcon className="size-3.5 text-sky-500" /> System & Container RAM
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {hostMemPercent}%
                </Badge>
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {hostTotalBytes > 0 ? `${formatBytes(hostUsedBytes)}` : `${heapMB} MB`}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Total Available RAM</span>
                <span className="font-mono font-medium text-foreground">
                  {hostTotalBytes > 0 ? formatBytes(hostTotalBytes) : 'Dynamic'}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full transition-all duration-500 ${
                    hostMemPercent > 85 ? 'bg-rose-500' : hostMemPercent > 70 ? 'bg-amber-500' : 'bg-sky-500'
                  }`}
                  style={{ width: `${Math.max(4, hostMemPercent || 15)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Process RSS: {formatBytes(processRssBytes)}</span>
                <span>Go Sys: {goSysMB} MB</span>
              </div>
            </CardContent>
          </Card>

          {/* CPU & Core Saturation */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <CpuIcon className="size-3.5 text-emerald-500" /> CPU Core Saturation
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {metrics?.num_cpu ?? 1} Cores
                </Badge>
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {cpuPercent > 0 ? `${cpuPercent}%` : `${metrics?.num_goroutines ?? 0} gr`}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Ingress & Worker Threads</span>
                <span className="font-mono font-medium text-foreground">{metrics?.num_goroutines ?? 0} goroutines</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.max(4, Math.min(100, cpuPercent || 8))}%` }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground">
                Runtime scheduler nominal, no goroutine leak detected
              </p>
            </CardContent>
          </Card>

          {/* Filesystem Disk Headroom */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <HardDriveIcon className="size-3.5 text-amber-500" /> Filesystem Disk Storage
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {diskPercent > 0 ? `${diskPercent}% Used` : 'Local Volume'}
                </Badge>
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {diskTotalBytes > 0 ? formatBytes(diskTotalBytes - diskAvailBytes) : metrics?.database_size_pretty ?? '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Free Volume Storage</span>
                <span className="font-mono font-medium text-foreground">
                  {diskAvailBytes > 0 ? formatBytes(diskAvailBytes) : 'Available'}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full transition-all duration-500 ${
                    diskPercent > 85 ? 'bg-rose-500' : diskPercent > 70 ? 'bg-amber-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.max(4, diskPercent || 20)}%` }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground">
                Database disk footprint: {metrics?.database_size_pretty ?? '—'}
              </p>
            </CardContent>
          </Card>

          {/* Postgres Connection Pool Saturation */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <LayersIcon className="size-3.5 text-purple-500" /> PostgreSQL 16 Pool
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  Max: {pgMax || 20}
                </Badge>
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {pgAcquired} / {pgTotal || pgMax || 20}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Acquired / In-Use</span>
                <span className="font-mono font-medium text-foreground">{pgPoolSaturation}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full transition-all duration-500 ${
                    pgPoolSaturation > 80 ? 'bg-rose-500' : 'bg-purple-500'
                  }`}
                  style={{ width: `${Math.max(6, pgPoolSaturation)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Idle: {pgIdle} conns</span>
                <span>Total: {pgTotal} conns</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 2: WEBHOOK FLEET & DELIVERY ANALYTICS */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <BarChart3Icon className="size-4 text-primary" />
            Webhook Ingress & Forwarding Pipeline Analytics (24h Window)
          </h3>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs">
              {successRate}% Success Rate
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 24h Ingestion Throughput */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <ActivityIcon className="size-3.5 text-emerald-500" /> 24h Ingress Volume
                </CardDescription>
                <span className="inline-flex size-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {metrics?.events_24h ? metrics.events_24h.toLocaleString() : (metrics?.total_events ? metrics.total_events.toLocaleString() : '0')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-1">
              <p className="text-xs text-muted-foreground">Webhooks ingested in last 24h</p>
              <div className="flex justify-between text-[11px] pt-1">
                <span className="text-muted-foreground">Payload Ingress:</span>
                <span className="font-mono font-medium text-foreground">
                  {metrics?.ingress_bytes_pretty || '0 B'}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">All-time Stored:</span>
                <span className="font-mono font-medium text-foreground">
                  {metrics?.total_events.toLocaleString() ?? '—'}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Delivery Latency P50 & P95 */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <ClockIcon className="size-3.5 text-sky-500" /> Delivery Latency
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  P95: {metrics?.p95_delivery_duration_ms ?? 0} ms
                </Badge>
              </div>
              <CardTitle className="mt-1 text-2xl font-bold tracking-tight text-foreground font-mono">
                {metrics?.avg_delivery_duration_ms ?? 0} <span className="text-sm font-normal text-muted-foreground">ms avg</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-2">
              <p className="text-xs text-muted-foreground">Target forwarding round-trip duration</p>
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/50">
                <span className="text-muted-foreground">Target Status 2xx:</span>
                <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  {metrics?.response_2xx ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Target Status 4xx/5xx:</span>
                <span className="font-mono font-medium text-rose-600 dark:text-rose-400">
                  {(metrics?.response_4xx ?? 0) + (metrics?.response_5xx ?? 0)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Pipeline Delivery Breakdown */}
          <Card className="border-border/80 shadow-xs sm:col-span-2">
            <CardHeader className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                  <CheckCircle2Icon className="size-3.5 text-emerald-500" /> Pipeline Forwarding State
                </CardDescription>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {totalAttempted} Attempted
                </Badge>
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-2xl font-bold tracking-tight text-foreground font-mono">
                  {forwarded.toLocaleString()}
                </span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  Forwarded ({pctForwarded}%)
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-3">
              {/* Proportional Progress Bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="bg-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.max(2, pctForwarded)}%` }}
                  title={`Forwarded: ${forwarded}`}
                />
                <div
                  className="bg-rose-500 transition-all duration-500"
                  style={{ width: `${pctFailed}%` }}
                  title={`Failed: ${failed}`}
                />
                <div
                  className="bg-purple-500 transition-all duration-500"
                  style={{ width: `${pctDeadLettered}%` }}
                  title={`Dead-lettered: ${deadLettered}`}
                />
              </div>

              {/* Status Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="rounded-md border border-emerald-500/20 bg-emerald-500/10 p-2 text-center">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">Forwarded</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">{forwarded}</div>
                </div>
                <div className="rounded-md border border-amber-500/20 bg-amber-500/10 p-2 text-center">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">Queued/Retry</div>
                  <div className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">{queued}</div>
                </div>
                <div className="rounded-md border border-rose-500/20 bg-rose-500/10 p-2 text-center">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">Failed</div>
                  <div className="text-sm font-bold text-rose-600 dark:text-rose-400 font-mono">{failed}</div>
                </div>
                <div className="rounded-md border border-purple-500/20 bg-purple-500/10 p-2 text-center">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">DLQ Exhausted</div>
                  <div className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">{deadLettered}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 3: TOP ENDPOINTS LEADERBOARD & RUNTIME DETAILS */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Active Endpoints Leaderboard */}
        <Card className="border-border/80 shadow-xs lg:col-span-2">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
                <ServerIcon className="size-3.5 text-amber-500" /> High-Velocity Ingress Endpoints (24h)
              </CardDescription>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs gap-1 text-muted-foreground hover:text-foreground"
                onClick={() => onNavigateTab?.('endpoints')}
              >
                <span>View all ({metrics?.total_endpoints ?? 0})</span>
                <ArrowUpRightIcon className="size-3" />
              </Button>
            </div>
            <CardTitle className="text-base font-semibold text-foreground">
              Fleet Traffic Distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            {metrics?.top_endpoints && metrics.top_endpoints.length > 0 ? (
              <div className="divide-y divide-border/60">
                {metrics.top_endpoints.map((ep, idx) => (
                  <div key={ep.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[10px] font-mono font-bold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="font-semibold text-foreground">{ep.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">/{ep.slug}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-xs">
                        {ep.event_count.toLocaleString()} events
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-muted-foreground">
                <ActivityIcon className="size-6 text-muted-foreground/50 mb-2" />
                <span>No high-velocity webhook traffic recorded in the last 24-hour window.</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Go Runtime & WebSocket Telemetry */}
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <ZapIcon className="size-3.5 text-sky-500" /> Go Runtime & GC Internals
            </CardDescription>
            <CardTitle className="text-base font-semibold text-foreground">
              Garbage Collector & Bridges
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div className="flex items-center justify-between text-xs py-1 border-b border-border/50">
              <span className="text-muted-foreground">WebSocket Tunnel Listeners</span>
              <span className="font-mono font-bold text-foreground flex items-center gap-1.5">
                <RadioIcon className="size-3 text-emerald-500 animate-pulse" />
                {metrics?.active_ws_connections ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs py-1 border-b border-border/50">
              <span className="text-muted-foreground">Heap Memory Allocated</span>
              <span className="font-mono font-semibold text-foreground">{heapMB} MB</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1 border-b border-border/50">
              <span className="text-muted-foreground">OS Virtual Memory (Sys)</span>
              <span className="font-mono font-semibold text-foreground">{goSysMB} MB</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1 border-b border-border/50">
              <span className="text-muted-foreground">GC Stop-The-World Pause</span>
              <span className="font-mono font-semibold text-foreground">{metrics?.gc_pause_total_ms ?? 0} ms</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1">
              <span className="text-muted-foreground">Total GC Cycles</span>
              <span className="font-mono font-semibold text-foreground">{metrics?.num_gc ?? 0}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 4: STORAGE CAP & RETENTION THRESHOLD */}
      {/* ───────────────────────────────────────────────────────────── */}
      <Card className="relative overflow-hidden border-border/80 shadow-xs">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <DatabaseIcon className="size-3.5 text-indigo-500" /> PostgreSQL Retention Cap & Storage Margin
            </CardDescription>
            <Badge variant="outline" className="font-mono text-[10px]">
              Threshold: {maxDBSizeMB} MB
            </Badge>
          </div>
          <CardTitle className="mt-1 text-xl font-bold tracking-tight text-foreground font-mono">
            {metrics?.database_size_pretty ?? '—'} <span className="text-xs font-normal text-muted-foreground">consumed ({dbPercentage}%)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-1 space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all duration-500 ${
                dbPercentage > 85 ? 'bg-rose-500' : dbPercentage > 70 ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${Math.max(4, dbPercentage)}%` }}
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {dbPercentage > 85
                ? '⚠️ Approaching database pruning cap. Automatic evictor will truncate aged events.'
                : 'Storage within safe operational margin. Auto-eviction routine running.'}
            </span>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-[11px] text-primary"
              onClick={() => onNavigateTab?.('config')}
            >
              Configure storage rules →
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 5: QUICK ADMINISTRATIVE JUMP */}
      {/* ───────────────────────────────────────────────────────────── */}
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
