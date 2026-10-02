import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  SaveIcon,
  SlidersIcon,
} from 'lucide-react'
import type { SystemMetrics } from '../../../types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type Props = {
  retentionHours: string
  maxDBSizeMB: string
  saveStatus: string | null
  onRetentionChange: (value: string) => void
  onMaxDBSizeChange: (value: string) => void
  onSave: (e: React.FormEvent) => void
  metrics?: SystemMetrics | null
}

const RETENTION_PRESETS = [
  { label: '24h Ephemeral', hours: '24' },
  { label: '48h Staging', hours: '48' },
  { label: '72h Default', hours: '72' },
  { label: '7 Days', hours: '168' },
  { label: '30 Days', hours: '720' },
]

export function ConfigTab({
  retentionHours,
  maxDBSizeMB,
  saveStatus,
  onRetentionChange,
  onMaxDBSizeChange,
  onSave,
  metrics,
}: Props) {
  const dbSizeBytes = metrics?.database_size_bytes ?? 0
  const maxBytes = (parseInt(maxDBSizeMB, 10) || 400) * 1024 * 1024
  const dbPercentage = Math.min(100, Math.round((dbSizeBytes / (maxBytes || 1)) * 100))

  return (
    <form onSubmit={onSave} className="space-y-6">
      {/* Storage Capacity Gauge Card */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="p-5 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                <DatabaseIcon className="size-4 text-indigo-500" />
                Database Storage Footprint & Emergency Limit
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                PostgreSQL storage footprint against the configured emergency pruning ceiling.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs self-start sm:self-center">
              Current: {metrics?.database_size_pretty ?? '—'} / {maxDBSizeMB} MB
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-5 pt-0 space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Database Capacity Consumed</span>
              <span className="font-semibold text-foreground">{dbPercentage}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full transition-all duration-500 ${
                  dbPercentage > 85 ? 'bg-rose-500' : dbPercentage > 70 ? 'bg-amber-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.max(4, dbPercentage)}%` }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground pt-1">
            <span className="flex items-center gap-1">
              <CheckCircle2Icon className="size-3 text-emerald-500" /> Background cron prune runs automatically
            </span>
            <span>Emergency prune activates at 100% capacity</span>
          </div>
        </CardContent>
      </Card>

      {/* Retention and Storage Policy Configuration Card */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
            <SlidersIcon className="size-4 text-primary" />
            Global Storage & Retention Governance Rules
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Define global retention defaults for webhooks and database safety thresholds across all tenant workspaces.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-1 space-y-5">
          {saveStatus ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2Icon className="size-4 shrink-0" />
              <span>{saveStatus}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {/* Retention Age */}
            <div className="space-y-2.5">
              <div className="space-y-1">
                <Label htmlFor="retention-hours" className="text-xs font-semibold">
                  Retention Age (Hours)
                </Label>
                <Input
                  id="retention-hours"
                  type="number"
                  min={1}
                  max={720}
                  value={retentionHours}
                  onChange={(e) => onRetentionChange(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              {/* Quick Presets */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-muted-foreground">Quick Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {RETENTION_PRESETS.map((p) => (
                    <Button
                      key={p.hours}
                      type="button"
                      variant={retentionHours === p.hours ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => onRetentionChange(p.hours)}
                      className="h-6 text-[11px] px-2"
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
            <div className="space-y-2.5">
              <div className="space-y-1">
                <Label htmlFor="max-db-size" className="text-xs font-semibold">
                  Emergency Prune DB Size Threshold (MB)
                </Label>
                <Input
                  id="max-db-size"
                  type="number"
                  min={50}
                  max={5000}
                  value={maxDBSizeMB}
                  onChange={(e) => onMaxDBSizeChange(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="rounded-lg bg-muted/40 p-2.5 text-[11px] text-muted-foreground border border-border/60">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <AlertCircleIcon className="size-3.5 text-amber-500" />
                  <span>Automatic Capacity Protection</span>
                </div>
                <p className="mt-1">
                  If Postgres database size breaches this limit, WireShed initiates FIFO emergency pruning of oldest events regardless of retention age.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              Changes take effect immediately across all background worker routines.
            </span>
            <Button type="submit" size="sm" className="gap-1.5 text-xs shadow-xs">
              <SaveIcon className="size-3.5" />
              Save Governance Rules
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  )
}
