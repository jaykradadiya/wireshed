import { HardDriveIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Props = {
  retentionHours: string
  maxDBSizeMB: string
  saveStatus: string | null
  onRetentionChange: (value: string) => void
  onMaxDBSizeChange: (value: string) => void
  onSave: (e: React.FormEvent) => void
}

export function ConfigTab({
  retentionHours,
  maxDBSizeMB,
  saveStatus,
  onRetentionChange,
  onMaxDBSizeChange,
  onSave,
}: Props) {
  return (
    <form onSubmit={onSave} className="space-y-4 pt-2">
      <div className="space-y-3 rounded-lg border border-border p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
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
        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="retention-hours">Retention Age (Hours)</Label>
            <Input
              id="retention-hours"
              type="number"
              min={1}
              max={720}
              value={retentionHours}
              onChange={(e) => onRetentionChange(e.target.value)}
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
              onChange={(e) => onMaxDBSizeChange(e.target.value)}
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
  )
}
