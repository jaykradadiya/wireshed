import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  LayersIcon,
  RefreshCwIcon,
  SaveIcon,
  SlidersIcon,
  Trash2Icon,
} from 'lucide-react'
import type { SystemMetrics } from '../../../types'
import type { PruneResult } from '../../../lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'

type Props = {
  retentionHours: string
  maxDBSizeMB: string
  maxEventsPerEndpoint: string
  saveStatus: string | null
  pruning?: boolean
  pruneResult?: PruneResult | null
  onRetentionChange: (value: string) => void
  onMaxDBSizeChange: (value: string) => void
  onMaxEventsChange: (value: string) => void
  onSave: (e: React.FormEvent) => void
  onTriggerPrune?: () => void
  metrics?: SystemMetrics | null
}

const RETENTION_PRESETS = [
  { label: '24h Ephemeral', hours: '24' },
  { label: '48h Staging', hours: '48' },
  { label: '72h Default', hours: '72' },
  { label: '7 Days', hours: '168' },
  { label: '30 Days', hours: '720' },
]

const EVENT_LIMIT_PRESETS = [
  { label: '50 Light', count: '50' },
  { label: '100 Standard (Default)', count: '100' },
  { label: '250 Expanded', count: '250' },
  { label: '500 Staging', count: '500' },
  { label: '1000 Heavy', count: '1000' },
]

export function ConfigTab({
  retentionHours,
  maxDBSizeMB,
  maxEventsPerEndpoint,
  saveStatus,
  pruning,
  pruneResult,
  onRetentionChange,
  onMaxDBSizeChange,
  onMaxEventsChange,
  onSave,
  onTriggerPrune,
  metrics,
}: Props) {
  const dbSizeBytes = metrics?.database_size_bytes ?? 0
  const maxBytes = (parseInt(maxDBSizeMB, 10) || 400) * 1024 * 1024
  const dbPercentage = Math.min(100, Math.round((dbSizeBytes / (maxBytes || 1)) * 100))

  return (
    <form onSubmit={onSave} className="space-y-6">
      {/* Storage Capacity Gauge Card (Double-Bezel Architecture) */}
      <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
        <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-5 space-y-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex size-6 items-center justify-center rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <DatabaseIcon className="size-3.5" aria-hidden="true" />
                </div>
                <h4 className="text-base font-semibold text-foreground tracking-tight">
                  Database Footprint & Dynamic Emergency Limit
                </h4>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                PostgreSQL storage footprint against the configured emergency pruning ceiling.
              </p>
            </div>
            <Badge variant="outline" className="font-mono text-xs tabular-nums self-start sm:self-center">
              Current: {metrics?.database_size_pretty ?? '—'} / {maxDBSizeMB} MB
            </Badge>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Database Capacity Consumed</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">{dbPercentage}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  dbPercentage > 85 ? 'bg-rose-500' : dbPercentage > 70 ? 'bg-amber-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.max(4, dbPercentage)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground pt-1">
              <span className="flex items-center gap-1.5">
                <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Background vacuum & cron prune routine active
              </span>
              <span className="font-mono text-[10px]">Emergency prune initiates at 100% threshold</span>
            </div>
          </div>
        </div>
      </div>

      {/* Retention and Storage Policy Configuration Card (Double-Bezel) */}
      <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
        <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-5 space-y-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          <div className="border-b border-border/50 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
                <SlidersIcon className="size-3.5" aria-hidden="true" />
              </div>
              <h4 className="text-base font-semibold text-foreground tracking-tight">
                Global Storage & Retention Governance Rules
              </h4>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Define global retention defaults, webhook event buffer limits, and database safety thresholds across all tenant workspaces.
            </p>
          </div>

          {saveStatus ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400 shadow-2xs">
              <CheckCircle2Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">{saveStatus}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {/* FIFO Event Store Limit per Webhook */}
            <div className="space-y-3 sm:col-span-2 rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <LayersIcon className="size-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <Label htmlFor="max-events" className="text-xs font-semibold cursor-pointer">
                      Max Stored Events Per Webhook (FIFO Store Limit)
                    </Label>
                  </div>
                  <p className="text-[11px] text-muted-foreground max-w-xl">
                    When a webhook receives more events than this limit, oldest events are evicted in FIFO order.
                    Individual endpoints can optionally override this limit.
                  </p>
                </div>
                <Input
                  id="max-events"
                  name="max-events"
                  type="number"
                  inputMode="numeric"
                  min={10}
                  max={10000}
                  value={maxEventsPerEndpoint}
                  onChange={(e) => onMaxEventsChange(e.target.value)}
                  className="font-mono text-xs w-full sm:w-28 tabular-nums bg-background focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              {/* Quick Presets for Event Limit */}
              <div className="space-y-1.5 pt-2 border-t border-border/50">
                <span className="text-[11px] text-muted-foreground">Quick Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {EVENT_LIMIT_PRESETS.map((p) => (
                    <Button
                      key={p.count}
                      type="button"
                      variant={maxEventsPerEndpoint === p.count ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => onMaxEventsChange(p.count)}
                      className="h-6.5 text-[11px] px-2.5 rounded-full cursor-pointer transition-all duration-150 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* Retention Age */}
            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="space-y-1">
                <Label htmlFor="retention-hours" className="text-xs font-semibold cursor-pointer">
                  Retention Age (Hours)
                </Label>
                <Input
                  id="retention-hours"
                  name="retention-hours"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={720}
                  value={retentionHours}
                  onChange={(e) => onRetentionChange(e.target.value)}
                  className="font-mono text-xs tabular-nums bg-background focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              {/* Quick Presets */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-muted-foreground">Quick Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {RETENTION_PRESETS.map((p) => (
                    <Button
                      key={p.hours}
                      type="button"
                      variant={retentionHours === p.hours ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => onRetentionChange(p.hours)}
                      className="h-6.5 text-[11px] px-2.5 rounded-full cursor-pointer transition-all duration-150 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Payloads older than this age are continuously purged by the background vacuum routine. Individual workspaces can override this rule.
              </p>
            </div>

            {/* Max DB Size Threshold */}
            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="space-y-1">
                <Label htmlFor="max-db-size" className="text-xs font-semibold cursor-pointer">
                  Emergency Prune DB Size Threshold (MB)
                </Label>
                <Input
                  id="max-db-size"
                  name="max-db-size"
                  type="number"
                  inputMode="numeric"
                  min={50}
                  max={5000}
                  value={maxDBSizeMB}
                  onChange={(e) => onMaxDBSizeChange(e.target.value)}
                  className="font-mono text-xs tabular-nums bg-background focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <div className="rounded-lg bg-card/80 p-3 text-[11px] text-muted-foreground border border-border/60 shadow-2xs">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <AlertCircleIcon className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Automatic Capacity Protection</span>
                </div>
                <p className="mt-1">
                  If Postgres database size breaches this limit, WireShed initiates FIFO emergency pruning of oldest events regardless of retention age.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              Changes take effect immediately across all background worker routines.
            </span>
            <Button
              type="submit"
              size="sm"
              className="gap-2 rounded-full px-4 text-xs font-medium cursor-pointer shadow-sm transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
            >
              <SaveIcon className="size-3.5" aria-hidden="true" />
              <span>Save Governance Rules</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Manual Maintenance Actions Card (Double-Bezel) */}
      <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border hover:shadow-sm">
        <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-card p-5 space-y-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          <div className="border-b border-border/50 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <RefreshCwIcon className="size-3.5" aria-hidden="true" />
              </div>
              <h4 className="text-base font-semibold text-foreground tracking-tight">
                Manual Maintenance & Immediate Fleet Sweeps
              </h4>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Execute on-demand sweeps across all endpoints to enforce FIFO storage ceilings immediately.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-muted/20 rounded-xl border border-border/60">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Trash2Icon className="size-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>Trigger Global FIFO Store Prune</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Immediately deletes events exceeding the {maxEventsPerEndpoint || 100} event ceiling per webhook across the entire platform.
              </p>
            </div>
            {onTriggerPrune && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pruning}
                onClick={onTriggerPrune}
                className="gap-1.5 text-xs h-8.5 rounded-full px-3.5 shrink-0 cursor-pointer transition-all duration-200 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
              >
                <RefreshCwIcon className={`size-3.5 text-indigo-600 dark:text-indigo-400 ${pruning ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
                <span>{pruning ? 'Pruning Fleet…' : 'Run Prune Now'}</span>
              </Button>
            )}
          </div>

          {pruneResult && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400 shadow-2xs">
              <CheckCircle2Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs tabular-nums">
                Prune complete: Removed {pruneResult.deleted_excess_events ?? 0} excess events across all endpoints in {pruneResult.duration_ms ?? 0}ms.
              </span>
            </div>
          )}
        </div>
      </div>
    </form>
  )
}
