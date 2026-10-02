import { useEffect, useMemo, useState } from 'react'
import {
  Building2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  ScrollTextIcon,
  SearchIcon,
  UserIcon,
} from 'lucide-react'
import { useAuditLog } from '../../../hooks/useAuditLog'
import type { Organization } from '../../../types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { CopyButton } from '@/components/ui/CopyButton'

type Props = {
  organizations: Organization[]
}

export function AuditLogTab({ organizations }: Props) {
  const [orgId, setOrgId] = useState<string | null>(organizations[0]?.id ?? null)
  const [search, setSearch] = useState('')
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null)

  const { entries, total, isLoading } = useAuditLog(orgId)

  useEffect(() => {
    if (!orgId && organizations.length > 0) {
      setOrgId(organizations[0].id)
    }
  }, [orgId, organizations])

  const filteredEntries = useMemo(() => {
    if (!search.trim()) return entries
    const searchLower = search.toLowerCase()
    return entries.filter((e) => {
      return (
        e.action.toLowerCase().includes(searchLower) ||
        (e.actor_email && e.actor_email.toLowerCase().includes(searchLower)) ||
        (e.resource_type && e.resource_type.toLowerCase().includes(searchLower)) ||
        (e.resource_id && e.resource_id.toLowerCase().includes(searchLower))
      )
    })
  }, [entries, search])

  function getActionBadgeVariant(action: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    const act = action.toLowerCase()
    if (act.includes('delete') || act.includes('disable') || act.includes('revoke')) {
      return 'destructive'
    }
    if (act.includes('update') || act.includes('patch') || act.includes('impersonate')) {
      return 'secondary'
    }
    return 'outline'
  }

  return (
    <div className="space-y-4">
      {/* Filter and Selection Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="flex items-center gap-2 w-full sm:w-80">
          <Building2Icon className="size-4 text-muted-foreground shrink-0" />
          <Select value={orgId ?? undefined} onValueChange={(v) => setOrgId(v)}>
            <SelectTrigger className="h-8 text-xs bg-background">
              <SelectValue placeholder="Select organization to audit" />
            </SelectTrigger>
            <SelectContent>
              {organizations.map((org) => (
                <SelectItem key={org.id} value={org.id} className="text-xs">
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="relative w-full sm:w-72">
          <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="Filter actions, actors, or resources..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs bg-background"
          />
        </div>
      </div>

      {/* Audit Log Stream */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
          <div className="flex items-center gap-2">
            <ScrollTextIcon className="size-3.5 text-primary" />
            <span>Forensic Audit Records {orgId ? `(${filteredEntries.length} of ${total})` : ''}</span>
          </div>
          <span>Tenant Governance Logs</span>
        </div>

        <div className="divide-y divide-border">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              Retrieving cryptographic audit events...
            </div>
          ) : !orgId ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              Please select an organization above to view its forensic audit trail.
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              No audit records match the current filter.
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const isExpanded = expandedEntryId === entry.id
              const hasExtra = entry.reason || (entry.metadata && Object.keys(entry.metadata).length > 0)

              return (
                <div key={entry.id} className="p-3.5 hover:bg-muted/20 transition space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={getActionBadgeVariant(entry.action)} className="font-mono text-[10px]">
                        {entry.action}
                      </Badge>
                      <span className="text-xs font-medium text-foreground">
                        {entry.resource_type}
                      </span>
                      {entry.resource_id ? (
                        <div className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                          <span>{entry.resource_id.slice(0, 12)}…</span>
                          <CopyButton value={entry.resource_id} />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <ClockIcon className="size-3" />
                      <span>{new Date(entry.created_at).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <UserIcon className="size-3 text-muted-foreground" />
                      <span>
                        Actor:{' '}
                        <strong className="text-foreground font-medium">
                          {entry.actor_email ?? entry.actor_user_id ?? 'System Routine'}
                        </strong>
                      </span>
                    </div>

                    {hasExtra ? (
                      <button
                        type="button"
                        onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                        className="text-[11px] text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        {isExpanded ? <ChevronDownIcon className="size-3" /> : <ChevronRightIcon className="size-3" />}
                        <span>{isExpanded ? 'Hide Details' : 'View Payload Diff'}</span>
                      </button>
                    ) : null}
                  </div>

                  {isExpanded && hasExtra ? (
                    <div className="rounded-lg bg-muted/50 p-3 text-xs font-mono text-muted-foreground border border-border/60 mt-2 space-y-1">
                      {entry.reason ? (
                        <div>
                          <strong className="text-foreground">Reason:</strong> {entry.reason}
                        </div>
                      ) : null}
                      {entry.metadata ? (
                        <pre className="overflow-x-auto text-[11px] text-foreground/90 pt-1">
                          {JSON.stringify(entry.metadata, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
