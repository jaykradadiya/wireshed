import { useMemo, useState } from 'react'
import {
  ArrowUpDownIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  GlobeIcon,
  LaptopIcon,
  LayersIcon,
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
import { CopyButton } from '@/components/ui/CopyButton'
import { webhookURL } from '@/lib/apiBase'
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
        {/* Total Events */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-indigo-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Total Events
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
                <RadioIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {analytics.total_events.toLocaleString()}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Ingress webhooks</p>
            </div>
          </div>
        </div>

        {/* Forward Attempts */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-sky-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Attempts
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-sky-500/20 bg-sky-500/10 text-sky-500">
                <SendIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {analytics.total_attempts.toLocaleString()}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Dispatch runs</p>
            </div>
          </div>
        </div>

        {/* Forwarded */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-emerald-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Forwarded
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                {analytics.forwarded.toLocaleString()}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Delivered clean</p>
            </div>
          </div>
        </div>

        {/* Failed / DLQ */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-rose-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Failed / DLQ
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-rose-500/20 bg-rose-500/10 text-rose-500">
                <XCircleIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-rose-700 dark:text-rose-300">
                {analytics.failed.toLocaleString()}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Dead-letter queue</p>
            </div>
          </div>
        </div>

        {/* Total Retrigger */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-amber-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Retriggers
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-amber-500/20 bg-amber-500/10 text-amber-500">
                <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-amber-700 dark:text-amber-300">
                {analytics.retriggered.toLocaleString()}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Replayed dispatches</p>
            </div>
          </div>
        </div>

        {/* Delivery Success Rate */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-teal-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Success Rate
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-teal-500/20 bg-teal-500/10 text-teal-500">
                <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {analytics.success_rate}%
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Platform average</p>
            </div>
          </div>
        </div>
      </div>

      {/* Fleet Inventory Distribution Strip */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/50 bg-card/40 px-3.5 py-2.5 text-xs">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground mr-1">
            Fleet Topology:
          </span>
          <Badge variant="outline" className="text-[11px] font-mono tabular-nums gap-1 bg-background/80 border-border/80">
            Total: <span className="font-bold text-foreground">{inventoryStats.total}</span>
          </Badge>
          <Badge variant="outline" className="text-[11px] font-mono tabular-nums gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30">
            <GlobeIcon className="size-3" aria-hidden="true" /> Public: {inventoryStats.publicCount}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-mono tabular-nums gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30">
            <LockIcon className="size-3" aria-hidden="true" /> Private: {inventoryStats.privateCount}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-mono tabular-nums gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
            <UserCheckIcon className="size-3" aria-hidden="true" /> User Claimed: {inventoryStats.userOwnedCount}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-mono tabular-nums gap-1 bg-muted/60 text-muted-foreground border-border/80">
            <LaptopIcon className="size-3" aria-hidden="true" /> Anonymous: {inventoryStats.anonymousCount}
          </Badge>
        </div>
      </div>

      {/* Filter, Search, and Sort Toolbar */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border/50 bg-card/40 p-3">
          {/* Search Input */}
          <div className="relative w-full sm:w-80">
            <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search slug, name, device ID, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Visibility filter segmented pills */}
            <div className="flex items-center rounded-lg border border-border/80 bg-background/80 p-0.5 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => setVisibilityFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  visibilityFilter === 'all'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All Vis
              </button>
              <button
                type="button"
                onClick={() => setVisibilityFilter('public')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  visibilityFilter === 'public'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Public
              </button>
              <button
                type="button"
                onClick={() => setVisibilityFilter('private')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  visibilityFilter === 'private'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Private
              </button>
            </div>

            {/* Ownership filter segmented pills */}
            <div className="flex items-center rounded-lg border border-border/80 bg-background/80 p-0.5 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => setOwnershipFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  ownershipFilter === 'all'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All Owners
              </button>
              <button
                type="button"
                onClick={() => setOwnershipFilter('user')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  ownershipFilter === 'user'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Claimed
              </button>
              <button
                type="button"
                onClick={() => setOwnershipFilter('anonymous')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  ownershipFilter === 'anonymous'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Anonymous
              </button>
            </div>

            {/* Sort Dropdown Selector */}
            <div className="flex items-center gap-1.5 text-xs rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 shadow-2xs">
              <ArrowUpDownIcon className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
              <label htmlFor="endpoint-sort-select" className="text-muted-foreground text-[11px] font-medium">
                Sort:
              </label>
              <select
                id="endpoint-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort endpoints by"
                className="bg-card text-foreground text-xs rounded px-1.5 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer pr-1"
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
      </div>

      {/* Endpoints Table / Master List */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-sm backdrop-blur-md">
        <div className="rounded-xl border border-border/50 bg-background/50 overflow-hidden">
          <div className="border-b border-border/70 bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground">
                Platform Endpoints ({filteredEndpoints.length})
              </span>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">Fleet Inventory & Delivery Analytics</span>
          </div>

          <div className="divide-y divide-border/60">
            {filteredEndpoints.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <LayersIcon className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">No endpoints found</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  No platform endpoints match your search or filter configuration.
                </p>
              </div>
            ) : (
              filteredEndpoints.map((ep) => {
                const ownerUser = ep.user_id ? usersByID.get(ep.user_id) : null
                const isPrivate = ep.visibility === 'private'
                const webhookUrl = webhookURL(ep.slug)
                const stats = ep.stats ?? {
                  total_events: 0,
                  total_attempts: 0,
                  forwarded: 0,
                  failed: 0,
                  retriggered: 0,
                  success_rate: 100,
                }

                return (
                  <div
                    key={ep.id}
                    className="flex flex-col gap-3 p-4 hover:bg-muted/30 transition-colors duration-150"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground">{ep.name}</span>
                          <Badge
                            variant={isPrivate ? 'outline' : 'outline'}
                            className={`text-[10px] gap-1 ${
                              isPrivate
                                ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {isPrivate ? (
                              <>
                                <LockIcon className="size-2.5" aria-hidden="true" /> Private
                              </>
                            ) : (
                              <>
                                <GlobeIcon className="size-2.5" aria-hidden="true" /> Public
                              </>
                            )}
                          </Badge>
                          {ep.is_paused ? (
                            <Badge variant="secondary" className="text-[10px] border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                              Paused
                            </Badge>
                          ) : null}
                          {stats.failed > 0 ? (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-mono tabular-nums">
                              {stats.failed} Failed
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <div className="flex items-center gap-1 font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/60">
                            <span className="text-[11px]">/h/{ep.slug}</span>
                            <CopyButton value={webhookUrl} label="Copy Webhook URL" />
                          </div>
                          <a
                            href={`/e/${ep.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-primary hover:text-primary/80 font-medium px-2 py-0.5 rounded-md hover:bg-primary/5 transition-colors"
                          >
                            <span>Open Inspector</span>
                            <ExternalLinkIcon className="size-2.5" aria-hidden="true" />
                          </a>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-0.5">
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
                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                          Created {new Date(ep.created_at).toLocaleDateString()}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                            Success:
                          </span>
                          <span
                            className={`text-xs font-mono font-bold tabular-nums ${
                              stats.success_rate >= 95
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : stats.success_rate >= 80
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {stats.success_rate}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* High-Density Real-Time Endpoint Analytics Strip */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50">
                      <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-mono tabular-nums">
                        <span className="text-muted-foreground">Events:</span>
                        <span className="font-semibold text-foreground">{stats.total_events}</span>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11px] font-mono tabular-nums">
                        <span className="text-muted-foreground">Attempts:</span>
                        <span className="font-semibold text-foreground">{stats.total_attempts}</span>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                        <span className="opacity-80">Forwarded:</span>
                        <span className="font-semibold">{stats.forwarded}</span>
                      </div>

                      <div
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                          stats.failed > 0
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : 'border-border/60 bg-muted/40 text-muted-foreground'
                        }`}
                      >
                        <span className="opacity-80">Failed:</span>
                        <span className="font-semibold">{stats.failed}</span>
                      </div>

                      <div
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                          stats.retriggered > 0
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'border-border/60 bg-muted/40 text-muted-foreground'
                        }`}
                      >
                        <span className="opacity-80">Retriggered:</span>
                        <span className="font-semibold">{stats.retriggered}</span>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-mono tabular-nums text-sky-700 dark:text-sky-300">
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
    </div>
  )
}
