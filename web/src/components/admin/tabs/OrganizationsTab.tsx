import { useEffect, useState } from 'react'
import { disableOrganization, restoreOrganization } from '../../../lib/api'
import { useWorkspaces } from '../../../hooks/useWorkspaces'
import type { Organization } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Props = {
  organizations: Organization[]
  onChanged: () => void
  onError: (message: string) => void
}

export function OrganizationsTab({ organizations, onChanged, onError }: Props) {
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(organizations[0]?.id ?? null)
  const { workspaces } = useWorkspaces(selectedOrgId)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!selectedOrgId && organizations.length > 0) {
      setSelectedOrgId(organizations[0].id)
    }
  }, [selectedOrgId, organizations])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
      onChanged()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 pt-2">
      <div className="rounded-lg border border-border">
        <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          All Organizations ({organizations.length})
        </div>
        <div className="max-h-56 divide-y divide-border overflow-y-auto">
          {organizations.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">No organizations found.</div>
          ) : (
            organizations.map((org) => (
              <div key={org.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                <button
                  type="button"
                  className="min-w-0 text-left"
                  onClick={() => setSelectedOrgId(org.id)}
                >
                  <div className="font-medium text-foreground">{org.name}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{org.id}</div>
                </button>
                <div className="flex items-center gap-1.5">
                  <Badge variant={org.is_active ? 'secondary' : 'destructive'}>
                    {org.is_active ? 'Active' : 'Disabled'}
                  </Badge>
                  {org.is_active ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-destructive"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await disableOrganization(org.id)
                        })
                      }
                    >
                      Disable
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await restoreOrganization(org.id)
                        })
                      }
                    >
                      Restore
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {selectedOrgId ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Workspaces for selected org
          </div>
          <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {organizations.map((org) => (
                <SelectItem key={org.id} value={org.id}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="divide-y divide-border rounded border border-border">
            {workspaces.map((ws) => (
              <div key={ws.id} className="px-2 py-1.5 text-xs">
                <span className="font-medium">{ws.name}</span>
                <span className="ml-2 text-muted-foreground">
                  retention {ws.retention_hours != null ? `${ws.retention_hours}h` : 'default'}
                </span>
              </div>
            ))}
            {workspaces.length === 0 ? (
              <div className="p-2 text-center text-xs text-muted-foreground">No workspaces</div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
