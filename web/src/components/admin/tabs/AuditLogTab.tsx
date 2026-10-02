import { useEffect, useState } from 'react'
import { useAuditLog } from '../../../hooks/useAuditLog'
import type { Organization } from '../../../types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Props = {
  organizations: Organization[]
}

export function AuditLogTab({ organizations }: Props) {
  const [orgId, setOrgId] = useState<string | null>(organizations[0]?.id ?? null)
  const { entries, total, isLoading } = useAuditLog(orgId)

  useEffect(() => {
    if (!orgId && organizations.length > 0) {
      setOrgId(organizations[0].id)
    }
  }, [orgId, organizations])

  return (
    <div className="space-y-3 pt-2">
      <Select
        value={orgId ?? undefined}
        onValueChange={(v) => setOrgId(v)}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select organization" />
        </SelectTrigger>
        <SelectContent>
          {organizations.map((org) => (
            <SelectItem key={org.id} value={org.id}>
              {org.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="rounded-lg border border-border">
        <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Audit Log {orgId ? `(${total})` : ''}
        </div>
        <div className="max-h-72 divide-y divide-border overflow-y-auto">
          {isLoading ? (
            <div className="p-4 text-center text-xs text-muted-foreground">Loading…</div>
          ) : !orgId ? (
            <div className="p-4 text-center text-xs text-muted-foreground">Select an organization</div>
          ) : entries.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">No audit entries</div>
          ) : (
            entries.map((entry) => (
              <div key={entry.id} className="p-3 text-xs">
                <div className="font-medium text-foreground">{entry.action}</div>
                <div className="text-[11px] text-muted-foreground">
                  {entry.actor_email ?? entry.actor_user_id ?? 'system'} · {entry.resource_type}
                  {entry.resource_id ? ` · ${entry.resource_id.slice(0, 8)}` : ''} ·{' '}
                  {new Date(entry.created_at).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
