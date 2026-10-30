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
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border/50 bg-card/40 p-3">
          <div className="flex items-center gap-2 w-full sm:w-80">
            <Building2Icon className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <Select value={orgId ?? undefined} onValueChange={(v) => setOrgId(v)}>
              <SelectTrigger className="h-8 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring">
                <SelectValue placeholder="Select organization to audit" />
              </SelectTrigger>
              <SelectContent>
                {organizations.map((org) => (
                  <SelectItem key={org.id} value={org.id} className="text-xs cursor-pointer">
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative w-full sm:w-80">
            <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              name="audit-filter"
              aria-label="Filter actions, actors, or resources"
              autoComplete="off"
              spellCheck={false}
              placeholder="Filter actions, actors, or resources…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>
      </div>

      {/* Forensic Audit Log Stream */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-sm backdrop-blur-md">
        <div className="rounded-xl border border-border/50 bg-background/50 overflow-hidden">
          <div className="border-b border-border/70 bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
            <div className="flex items-center gap-2">
              <ScrollTextIcon className="size-3.5 text-primary" aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground">
                Forensic Audit Records {orgId ? `(${filteredEntries.length} of ${total})` : ''}
              </span>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">Tenant Governance Logs</span>
          </div>

          <div className="divide-y divide-border/60">
            {isLoading ? (
              <div className="py-14 text-center text-xs text-muted-foreground space-y-2">
                <div className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-muted/40 animate-pulse text-muted-foreground">
                  <ScrollTextIcon className="size-4" aria-hidden="true" />
                </div>
                <p>Retrieving cryptographic audit events…</p>
              </div>
            ) : !orgId ? (
              <div className="py-14 text-center text-xs text-muted-foreground">
                Please select an organization above to view its forensic audit trail.
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <ScrollTextIcon className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">No audit records found</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  No forensic activity recorded matching the current filter parameters.
                </p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isExpanded = expandedEntryId === entry.id
                const hasExtra = entry.reason || (entry.metadata && Object.keys(entry.metadata).length > 0)
                const badgeVariant = getActionBadgeVariant(entry.action)

                return (
                  <div
                    key={entry.id}
                    className="p-4 hover:bg-muted/30 transition-colors duration-150 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={badgeVariant}
                          className={`font-mono text-[10px] tracking-wide uppercase ${
                            badgeVariant === 'destructive'
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : badgeVariant === 'secondary'
                              ? 'border-border/80 bg-muted/80 text-foreground'
                              : 'border-border/80 text-muted-foreground'
                          }`}
                        >
                          {entry.action}
                        </Badge>
                        <span className="text-xs font-semibold text-foreground">
                          {entry.resource_type}
                        </span>
                        {entry.resource_id ? (
                          <div className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/60">
                            <span>{entry.resource_id.slice(0, 12)}…</span>
                            <CopyButton value={entry.resource_id} />
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-muted-foreground">
                        <ClockIcon className="size-3" aria-hidden="true" />
                        <span>{new Date(entry.created_at).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <UserIcon className="size-3 text-muted-foreground" aria-hidden="true" />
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
                          className="text-[11px] text-primary hover:text-primary/80 font-medium flex items-center gap-1 cursor-pointer px-2 py-0.5 rounded-md hover:bg-primary/5 transition-colors"
                        >
                          {isExpanded ? (
                            <ChevronDownIcon className="size-3" aria-hidden="true" />
                          ) : (
                            <ChevronRightIcon className="size-3" aria-hidden="true" />
                          )}
                          <span>{isExpanded ? 'Hide Details' : 'View Payload Diff'}</span>
                        </button>
                      ) : null}
                    </div>

                    {isExpanded && hasExtra ? (
                      <div className="rounded-xl bg-muted/40 p-3.5 text-xs font-mono text-muted-foreground border border-border/70 mt-2 space-y-1.5">
                        {entry.reason ? (
                          <div>
                            <strong className="text-foreground font-sans text-xs">Reason:</strong>{' '}
                            <span className="font-sans text-xs text-foreground/90">{entry.reason}</span>
                          </div>
                        ) : null}
                        {entry.metadata ? (
                          <pre className="overflow-x-auto text-[11px] text-foreground/90 pt-1 leading-relaxed">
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
    </div>
  )
}
