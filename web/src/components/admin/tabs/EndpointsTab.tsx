import { useMemo, useState } from 'react'
import {
  ArrowUpDownIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  GlobeIcon,
  LaptopIcon,
  LockIcon,
  RadioIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  XCircleIcon,
} from 'lucide-react'
import type { Endpoint, EndpointStats, SystemMetrics, User } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { CopyButton } from '@/components/ui/CopyButton'
import { aggregateEndpointStats, sortEndpoints } from '@/lib/endpointAnalytics'

type Props = {
  endpoints: Endpoint[]
  usersByID: Map<string, User>
  totalAnalytics?: EndpointStats | null
  metrics?: SystemMetrics | null
}

type VisibilityFilter = 'all' | 'public' | 'private'
type OwnershipFilter = 'all' | 'user' | 'anonymous'
type SortOption = 'default' | 'events' | 'attempts' | 'failures' | 'retriggers'

export function EndpointsTab({ endpoints, usersByID, totalAnalytics, metrics: _metrics }: Props) {
  const [search, setSearch] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all')
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all')
  const [sortBy, setSortBy] = useState<SortOption>('default')

  const inventoryStats = useMemo(() => {
    const total = endpoints.length
    const publicCount = endpoints.filter((e) => e.visibility !== 'private').length
    const privateCount = endpoints.filter((e) => e.visibility === 'private').length
    const userOwnedCount = endpoints.filter((e) => Boolean(e.user_id)).length
    const anonymousCount = endpoints.filter((e) => !e.user_id).length
    return { total, publicCount, privateCount, userOwnedCount, anonymousCount }
  }, [endpoints])

  const filteredEndpoints = useMemo(() => {
    const list = endpoints.filter((ep) => {
      const ownerUser = ep.user_id ? usersByID.get(ep.user_id) : null
      const ownerEmail = ownerUser?.email ?? ''
      const searchLower = search.toLowerCase()

      const matchesSearch =
        ep.name.toLowerCase().includes(searchLower) ||
        ep.slug.toLowerCase().includes(searchLower) ||
        (ep.device_id && ep.device_id.toLowerCase().includes(searchLower)) ||
        ownerEmail.toLowerCase().includes(searchLower)

      const matchesVisibility =
        visibilityFilter === 'all'
          ? true
          : visibilityFilter === 'public'
          ? ep.visibility !== 'private'
          : ep.visibility === 'private'

      const matchesOwnership =
        ownershipFilter === 'all'
          ? true
          : ownershipFilter === 'user'
          ? Boolean(ep.user_id)
          : !ep.user_id

      return matchesSearch && matchesVisibility && matchesOwnership
    })

    return sortEndpoints(list, sortBy)
  }, [endpoints, search, visibilityFilter, ownershipFilter, sortBy, usersByID])

  // Aggregate delivery analytics across currently displayed endpoints or fallback to backend total
  const analytics = useMemo(() => {
    if (
      totalAnalytics &&
      visibilityFilter === 'all' &&
      ownershipFilter === 'all' &&
      !search.trim()
    ) {
      return totalAnalytics
    }

    return aggregateEndpointStats(filteredEndpoints)
  }, [filteredEndpoints, totalAnalytics, visibilityFilter, ownershipFilter, search])

  return (
    <div className="space-y-4">
      {/* Platform Total Analytics Banner (Events, Retriggers, Forwarded, Failed, Success, Attempts) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <RadioIcon className="size-3.5 text-indigo-500" /> Total Events
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {analytics.total_events.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">Ingress webhooks received</div>
        </Card>

        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <SendIcon className="size-3.5 text-sky-500" /> Forward Attempts
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {analytics.total_attempts.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">Total dispatch executions</div>
        </Card>

        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <CheckCircle2Icon className="size-3.5 text-emerald-500" /> Forwarded
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
            {analytics.forwarded.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">Delivered successfully</div>
        </Card>

        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <XCircleIcon className="size-3.5 text-rose-500" /> Failed / DLQ
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
            {analytics.failed.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">Failed attempts or dead-letter</div>
        </Card>

        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <RotateCcwIcon className="size-3.5 text-amber-500" /> Total Retrigger
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400">
            {analytics.retriggered.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">Retried & replayed dispatches</div>
        </Card>

        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <ShieldCheckIcon className="size-3.5 text-teal-500" /> Delivery Success
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {analytics.success_rate}%
          </div>
          <div className="text-[10px] text-muted-foreground">Forwarding success rate</div>
        </Card>
      </div>

      {/* Fleet Inventory Distribution Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs">
        <span className="font-semibold text-muted-foreground mr-1 text-[11px] uppercase tracking-wider">
          Fleet Topology:
        </span>
        <Badge variant="outline" className="text-[11px] font-mono gap-1 bg-background">
          Total: <span className="font-bold text-foreground">{inventoryStats.total}</span>
        </Badge>
        <Badge variant="outline" className="text-[11px] font-mono gap-1 bg-background text-sky-600 dark:text-sky-400">
          <GlobeIcon className="size-2.5" /> Public: {inventoryStats.publicCount}
        </Badge>
        <Badge variant="outline" className="text-[11px] font-mono gap-1 bg-background text-amber-600 dark:text-amber-400">
          <LockIcon className="size-2.5" /> Private: {inventoryStats.privateCount}
        </Badge>
        <Badge variant="outline" className="text-[11px] font-mono gap-1 bg-background text-emerald-600 dark:text-emerald-400">
          <UserCheckIcon className="size-2.5" /> User Claimed: {inventoryStats.userOwnedCount}
        </Badge>
        <Badge variant="outline" className="text-[11px] font-mono gap-1 bg-background text-muted-foreground">
          <LaptopIcon className="size-2.5" /> Anonymous: {inventoryStats.anonymousCount}
        </Badge>
      </div>

      {/* Filter, Search, and Sort Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div className="relative w-full sm:w-72">
          <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="Search slug, name, device ID, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs bg-background"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Visibility filter */}
          <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVisibilityFilter('all')}
              className={`px-2 py-0.5 rounded-sm transition ${
                visibilityFilter === 'all' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All Vis
            </button>
            <button
              type="button"
              onClick={() => setVisibilityFilter('public')}
              className={`px-2 py-0.5 rounded-sm transition ${
                visibilityFilter === 'public' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Public
            </button>
            <button
              type="button"
              onClick={() => setVisibilityFilter('private')}
              className={`px-2 py-0.5 rounded-sm transition ${
                visibilityFilter === 'private' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Private
            </button>
          </div>

          {/* Ownership filter */}
          <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setOwnershipFilter('all')}
              className={`px-2 py-0.5 rounded-sm transition ${
                ownershipFilter === 'all' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All Owners
            </button>
            <button
              type="button"
              onClick={() => setOwnershipFilter('user')}
              className={`px-2 py-0.5 rounded-sm transition ${
                ownershipFilter === 'user' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Claimed
            </button>
            <button
              type="button"
              onClick={() => setOwnershipFilter('anonymous')}
              className={`px-2 py-0.5 rounded-sm transition ${
                ownershipFilter === 'anonymous' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Anonymous
            </button>
          </div>

          {/* Sort Dropdown / Selector */}
          <div className="flex items-center gap-1 text-xs rounded-md border border-border bg-background px-2 py-1">
            <ArrowUpDownIcon className="size-3 text-muted-foreground shrink-0" />
            <span className="text-muted-foreground text-[11px]">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-transparent text-foreground text-xs focus:outline-none cursor-pointer"
            >
              <option value="default">Default (Name)</option>
              <option value="events">Most Events</option>
              <option value="attempts">Most Attempts</option>
              <option value="retriggers">Most Retriggers</option>
              <option value="failures">Most Failures</option>
            </select>
          </div>
        </div>
      </div>

      {/* Endpoints Table / List */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
          <span>Platform Endpoints ({filteredEndpoints.length})</span>
          <span>Showing fleet inventory & delivery analytics</span>
        </div>

        <div className="divide-y divide-border">
          {filteredEndpoints.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              No platform endpoints found matching your criteria.
            </div>
          ) : (
            filteredEndpoints.map((ep) => {
              const ownerUser = ep.user_id ? usersByID.get(ep.user_id) : null
              const isPrivate = ep.visibility === 'private'
              const webhookUrl = `${window.location.origin}/h/${ep.slug}`
              const stats = ep.stats ?? {
                total_events: 0,
                total_attempts: 0,
                forwarded: 0,
                failed: 0,
                retriggered: 0,
                success_rate: 100,
              }

              return (
                <div key={ep.id} className="flex flex-col gap-3 p-4 hover:bg-muted/20 transition">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">{ep.name}</span>
                        <Badge
                          variant={isPrivate ? 'destructive' : 'outline'}
                          className="text-[10px] gap-1"
                        >
                          {isPrivate ? (
                            <>
                              <LockIcon className="size-2.5" /> Private
                            </>
                          ) : (
                            <>
                              <GlobeIcon className="size-2.5 text-sky-500" /> Public
                            </>
                          )}
                        </Badge>
                        {ep.is_paused ? (
                          <Badge variant="secondary" className="text-[10px] text-amber-500">
                            Paused
                          </Badge>
                        ) : null}
                        {stats.failed > 0 ? (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            {stats.failed} Failed
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <div className="flex items-center gap-1 font-mono text-muted-foreground bg-muted/50 px-2 py-0.5 rounded">
                          <span>/h/{ep.slug}</span>
                          <CopyButton value={webhookUrl} label="Copy Webhook URL" />
                        </div>
                        <a
                          href={`/e/${ep.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-primary hover:underline flex items-center gap-1 ml-1"
                        >
                          <span>Open Inspector</span>
                          <ExternalLinkIcon className="size-2.5" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-1">
                        <div>
                          Owner:{' '}
                          {ownerUser ? (
                            <span className="font-medium text-foreground">{ownerUser.email}</span>
                          ) : (
                            <span className="italic text-muted-foreground">Anonymous</span>
                          )}
                        </div>
                        {ep.device_id ? (
                          <div className="font-mono text-[10px] flex items-center gap-1">
                            <span>Device: {ep.device_id.slice(0, 12)}…</span>
                            <CopyButton value={ep.device_id} />
                          </div>
                        ) : null}
                        {ep.forward_to ? (
                          <div className="truncate max-w-xs font-mono text-[10px]">
                            Forward: {ep.forward_to}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-1 shrink-0">
                      <span className="text-[11px] text-muted-foreground">
                        Created {new Date(ep.created_at).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Success:</span>
                        <span className={`text-xs font-mono font-semibold ${
                          stats.success_rate >= 95
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : stats.success_rate >= 80
                            ? 'text-amber-500'
                            : 'text-rose-500'
                        }`}>
                          {stats.success_rate}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* High-Density Real-Time Endpoint Analytics Strip */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/40">
                    <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-mono">
                      <span className="text-muted-foreground">Events:</span>
                      <span className="font-semibold text-foreground">{stats.total_events}</span>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-mono">
                      <span className="text-muted-foreground">Attempts:</span>
                      <span className="font-semibold text-foreground">{stats.total_attempts}</span>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      <span className="opacity-80">Forwarded:</span>
                      <span className="font-semibold">{stats.forwarded}</span>
                    </div>

                    <div className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                      stats.failed > 0
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'border-border/60 bg-muted/40 text-muted-foreground'
                    }`}>
                      <span className="opacity-80">Failed:</span>
                      <span className="font-semibold">{stats.failed}</span>
                    </div>

                    <div className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                      stats.retriggered > 0
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-border/60 bg-muted/40 text-muted-foreground'
                    }`}>
                      <span className="opacity-80">Retriggered:</span>
                      <span className="font-semibold">{stats.retriggered}</span>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-mono text-sky-600 dark:text-sky-400">
                      <span className="opacity-80">Delivery:</span>
                      <span className="font-semibold">{stats.success_rate}%</span>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
