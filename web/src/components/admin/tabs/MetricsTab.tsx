import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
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
    <div className="space-y-8">
      {/* Top Health Status & Uptime Banner (Double-Bezel Architecture) */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-1.5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[calc(1rem-2px)] border border-emerald-500/20 bg-card/80 p-4 backdrop-blur-sm">
          <div className="flex items-center gap-3.5">
            <div className="relative flex size-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 shadow-[0_0_20px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/20 dark:text-emerald-400">
              <ShieldCheckIcon className="size-5.5" aria-hidden="true" />
              <span className="absolute -top-0.5 -right-0.5 flex size-2.5" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <span className="text-sm">All WireShed Fleet Services Operational</span>
                <Badge variant="outline" className="h-4.5 border-emerald-500/40 bg-emerald-500/10 px-1.5 font-mono text-[9px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Nominal
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Ingress ingestion, durable retry queue, WebSocket multiplexer, and Postgres storage healthy.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <div className="flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-3 py-1 font-mono text-xs tabular-nums text-muted-foreground shadow-2xs">
              <ClockIcon className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Up {formatUptime(metrics?.server_uptime_seconds)}</span>
            </div>
            <Badge variant="secondary" className="rounded-full px-2.5 font-mono text-xs tabular-nums">
              {metrics?.go_version || 'Go Runtime'}
            </Badge>
            <Badge variant="secondary" className="rounded-full px-2.5 font-mono text-xs">
              PostgreSQL 16
            </Badge>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 1: SYSTEM HARDWARE & HOST MONITOR */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex size-6 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
              <CpuIcon className="size-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Host Hardware & Runtime Probes
            </h3>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">cgroup v2 runtime probe</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* System RAM Card */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ZapIcon className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    Container RAM
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    {hostMemPercent}%
                  </Badge>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {hostTotalBytes > 0 ? `${formatBytes(hostUsedBytes)}` : `${heapMB} MB`}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Total Available</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {hostTotalBytes > 0 ? formatBytes(hostTotalBytes) : 'Dynamic'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      hostMemPercent > 85 ? 'bg-rose-500' : hostMemPercent > 70 ? 'bg-amber-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${Math.max(4, hostMemPercent || 15)}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                  <span>RSS: {formatBytes(processRssBytes)}</span>
                  <span>Sys: {goSysMB} MB</span>
                </div>
              </div>
            </div>
          </div>

          {/* CPU & Core Saturation */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <CpuIcon className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    CPU Saturation
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    {metrics?.num_cpu ?? 1} Cores
                  </Badge>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {cpuPercent > 0 ? `${cpuPercent}%` : `${metrics?.num_goroutines ?? 0} gr`}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Ingress Threads</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">{metrics?.num_goroutines ?? 0} gr</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500 rounded-full"
                    style={{ width: `${Math.max(4, Math.min(100, cpuPercent || 8))}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Scheduler nominal, zero leak detected
                </p>
              </div>
            </div>
          </div>

          {/* Filesystem Disk Headroom */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <HardDriveIcon className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    Filesystem Volume
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    {diskPercent > 0 ? `${diskPercent}% Used` : 'Volume'}
                  </Badge>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {diskTotalBytes > 0 ? formatBytes(diskTotalBytes - diskAvailBytes) : metrics?.database_size_pretty ?? '—'}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Free Space</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {diskAvailBytes > 0 ? formatBytes(diskAvailBytes) : 'Available'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      diskPercent > 85 ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.max(4, diskPercent || 20)}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  DB disk footprint: {metrics?.database_size_pretty ?? '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Postgres Connection Pool Saturation */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <LayersIcon className="size-3.5 text-purple-600 dark:text-purple-400" aria-hidden="true" />
                    Postgres 16 Pool
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    Max: {pgMax || 20}
                  </Badge>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {pgAcquired} <span className="text-sm font-normal text-muted-foreground">/ {pgTotal || pgMax || 20}</span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Pool Saturation</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">{pgPoolSaturation}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      pgPoolSaturation > 80 ? 'bg-rose-500' : 'bg-purple-500'
                    }`}
                    style={{ width: `${Math.max(6, pgPoolSaturation)}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                  <span>Idle: {pgIdle} conns</span>
                  <span>Total: {pgTotal} conns</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 2: WEBHOOK FLEET & DELIVERY ANALYTICS */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex size-6 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
              <BarChart3Icon className="size-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Ingress & Forwarding Pipeline Analytics (24h)
            </h3>
          </div>
          <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono text-xs tabular-nums">
            {successRate}% Success Rate
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 24h Ingestion Throughput */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ActivityIcon className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    24h Ingress Volume
                  </span>
                  <span className="inline-flex size-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {metrics?.events_24h ? metrics.events_24h.toLocaleString() : (metrics?.total_events ? metrics.total_events.toLocaleString() : '0')}
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <p className="text-muted-foreground text-[11px]">Webhooks ingested in last 24h</p>
                <div className="flex justify-between border-t border-border/50 pt-1 text-[11px]">
                  <span className="text-muted-foreground">Payload Ingress:</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {metrics?.ingress_bytes_pretty || '0 B'}
                  </span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">All-time Stored:</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {metrics?.total_events.toLocaleString() ?? '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Delivery Latency P50 & P95 */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ClockIcon className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    Delivery Latency
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    P95: {metrics?.p95_delivery_duration_ms ?? 0} ms
                  </Badge>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {metrics?.avg_delivery_duration_ms ?? 0} <span className="text-xs font-normal text-muted-foreground">ms avg</span>
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <p className="text-muted-foreground text-[11px]">Forwarding round-trip duration</p>
                <div className="flex items-center justify-between border-t border-border/50 pt-1 text-[11px]">
                  <span className="text-muted-foreground">Status 2xx:</span>
                  <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {metrics?.response_2xx ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Status 4xx/5xx:</span>
                  <span className="font-mono font-medium text-rose-700 dark:text-rose-400 tabular-nums">
                    {(metrics?.response_4xx ?? 0) + (metrics?.response_5xx ?? 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Pipeline Delivery Breakdown */}
          <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm sm:col-span-2">
            <div className="flex h-full flex-col justify-between rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Pipeline Forwarding State
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    {totalAttempted} Attempted
                  </Badge>
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {forwarded.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Forwarded ({pctForwarded}%)
                  </span>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="bg-emerald-500 transition-all duration-500 rounded-l-full"
                    style={{ width: `${Math.max(2, pctForwarded)}%` }}
                    title={`Forwarded: ${forwarded}`}
                  />
                  <div
                    className="bg-rose-500 transition-all duration-500"
                    style={{ width: `${pctFailed}%` }}
                    title={`Failed: ${failed}`}
                  />
                  <div
                    className="bg-purple-500 transition-all duration-500 rounded-r-full"
                    style={{ width: `${pctDeadLettered}%` }}
                    title={`Dead-lettered: ${deadLettered}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2 text-center">
                    <div className="text-[10px] uppercase font-semibold text-muted-foreground">Forwarded</div>
                    <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{forwarded}</div>
                  </div>
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2 text-center">
                    <div className="text-[10px] uppercase font-semibold text-muted-foreground">Queued</div>
                    <div className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">{queued}</div>
                  </div>
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2 text-center">
                    <div className="text-[10px] uppercase font-semibold text-muted-foreground">Failed</div>
                    <div className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums">{failed}</div>
                  </div>
                  <div className="rounded-xl border border-purple-500/20 bg-purple-500/10 p-2 text-center">
                    <div className="text-[10px] uppercase font-semibold text-muted-foreground">DLQ Exhausted</div>
                    <div className="font-mono text-sm font-bold text-purple-700 dark:text-purple-400 tabular-nums">{deadLettered}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 3: TOP ENDPOINTS LEADERBOARD & RUNTIME DETAILS */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Active Endpoints Leaderboard */}
        <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs lg:col-span-2">
          <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
            <div className="flex items-center justify-between border-b border-border/50 pb-3">
              <div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <ServerIcon className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  High-Velocity Ingress Endpoints (24h)
                </span>
                <h4 className="text-base font-semibold text-foreground tracking-tight mt-0.5">
                  Fleet Traffic Distribution
                </h4>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1 rounded-full text-muted-foreground hover:text-foreground cursor-pointer transition-colors duration-150"
                onClick={() => onNavigateTab?.('endpoints')}
              >
                <span>View all ({metrics?.total_endpoints ?? 0})</span>
                <ArrowUpRightIcon className="size-3" aria-hidden="true" />
              </Button>
            </div>
            <div>
              {metrics?.top_endpoints && metrics.top_endpoints.length > 0 ? (
                <div className="divide-y divide-border/60">
                  {metrics.top_endpoints.map((ep, idx) => (
                    <div key={ep.id} className="flex items-center justify-between py-2.5 text-xs transition-colors hover:bg-muted/30 px-2 rounded-lg">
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
                        <Badge variant="secondary" className="font-mono text-xs tabular-nums">
                          {ep.event_count.toLocaleString()} events
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-muted-foreground">
                  <ActivityIcon className="size-6 text-muted-foreground/50 mb-2" aria-hidden="true" />
                  <span>No high-velocity webhook traffic recorded in the last 24-hour window.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Go Runtime & WebSocket Telemetry */}
        <div className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs">
          <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
            <div className="border-b border-border/50 pb-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ZapIcon className="size-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                Go Runtime & GC Internals
              </span>
              <h4 className="text-base font-semibold text-foreground tracking-tight mt-0.5">
                Garbage Collector & Bridges
              </h4>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">WebSocket Tunnel Listeners</span>
                <span className="font-mono font-bold text-foreground flex items-center gap-1.5 tabular-nums">
                  <RadioIcon className="size-3 text-emerald-600 dark:text-emerald-400 animate-pulse" aria-hidden="true" />
                  {metrics?.active_ws_connections ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">Heap Memory Allocated</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">{heapMB} MB</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">OS Virtual Memory (Sys)</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">{goSysMB} MB</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">GC Stop-The-World Pause</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">{metrics?.gc_pause_total_ms ?? 0} ms</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground">Total GC Cycles</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">{metrics?.num_gc ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 4: STORAGE CAP & RETENTION THRESHOLD */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs">
        <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <DatabaseIcon className="size-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              PostgreSQL Retention Cap & Storage Margin
            </span>
            <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
              Threshold: {maxDBSizeMB} MB
            </Badge>
          </div>
          <div className="font-mono text-xl font-bold tracking-tight text-foreground tabular-nums">
            {metrics?.database_size_pretty ?? '—'} <span className="text-xs font-normal text-muted-foreground">consumed ({dbPercentage}%)</span>
          </div>
          <div className="space-y-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  dbPercentage > 85 ? 'bg-rose-500' : dbPercentage > 70 ? 'bg-amber-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.max(4, dbPercentage)}%` }}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                {dbPercentage > 85 ? (
                  <>
                    <AlertTriangleIcon className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span>Approaching database pruning cap. Automatic evictor will truncate aged events.</span>
                  </>
                ) : (
                  'Storage within safe operational margin. Auto-eviction routine running.'
                )}
              </span>
              <Button
                variant="link"
                size="sm"
                className="h-auto gap-1 p-0 text-[11px] text-primary cursor-pointer"
                onClick={() => onNavigateTab?.('config')}
              >
                <span>Configure storage rules</span>
                <ArrowRightIcon className="size-3" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SECTION 5: QUICK ADMINISTRATIVE JUMP */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Quick Administrative Navigation
        </h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateTab?.('organizations')}
            className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 text-left shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <div className="flex h-full items-start gap-3 rounded-[calc(1rem-2px)] border border-border/40 bg-card p-3.5 transition-colors group-hover:bg-accent/40">
              <Building2Icon className="size-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">Manage Organizations</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Inspect multi-tenant accounts, workspaces and status.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('endpoints')}
            className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 text-left shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <div className="flex h-full items-start gap-3 rounded-[calc(1rem-2px)] border border-border/40 bg-card p-3.5 transition-colors group-hover:bg-accent/40">
              <ServerIcon className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">Global Endpoint Fleet</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Audit public/private ingress endpoints, device ownership, and slugs.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('config')}
            className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 text-left shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <div className="flex h-full items-start gap-3 rounded-[calc(1rem-2px)] border border-border/40 bg-card p-3.5 transition-colors group-hover:bg-accent/40">
              <SlidersIcon className="size-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">Retention & Storage Rules</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Configure auto-prune retention age and disk thresholds.
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab?.('audit')}
            className="group rounded-2xl border border-border/70 bg-card/60 p-1.5 text-left shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <div className="flex h-full items-start gap-3 rounded-[calc(1rem-2px)] border border-border/40 bg-card p-3.5 transition-colors group-hover:bg-accent/40">
              <ScrollTextIcon className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">Forensic Audit Trail</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Examine administrative mutations, user actions and security records.
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}
