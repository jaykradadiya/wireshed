import { useMemo, useState } from 'react'
import {
  ExternalLinkIcon,
  GlobeIcon,
  LaptopIcon,
  LockIcon,
  SearchIcon,
  UserCheckIcon,
} from 'lucide-react'
import type { Endpoint, User } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { CopyButton } from '@/components/ui/CopyButton'

type Props = {
  endpoints: Endpoint[]
  usersByID: Map<string, User>
}

type VisibilityFilter = 'all' | 'public' | 'private'
type OwnershipFilter = 'all' | 'user' | 'anonymous'

export function EndpointsTab({ endpoints, usersByID }: Props) {
  const [search, setSearch] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all')
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all')

  const stats = useMemo(() => {
    const total = endpoints.length
    const publicCount = endpoints.filter((e) => e.visibility !== 'private').length
    const privateCount = endpoints.filter((e) => e.visibility === 'private').length
    const userOwnedCount = endpoints.filter((e) => Boolean(e.user_id)).length
    const anonymousCount = endpoints.filter((e) => !e.user_id).length
    return { total, publicCount, privateCount, userOwnedCount, anonymousCount }
  }, [endpoints])

  const filteredEndpoints = useMemo(() => {
    return endpoints.filter((ep) => {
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
  }, [endpoints, search, visibilityFilter, ownershipFilter, usersByID])

  return (
    <div className="space-y-4">
      {/* Top Fleet Stats Banner */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground">Total Fleet</div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.total}</div>
          <div className="text-[10px] text-muted-foreground">Platform Endpoints</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <GlobeIcon className="size-3 text-sky-500" /> Public Ingress
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.publicCount}</div>
          <div className="text-[10px] text-muted-foreground">Open endpoints</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <LockIcon className="size-3 text-amber-500" /> Private Ingress
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.privateCount}</div>
          <div className="text-[10px] text-muted-foreground">Secret token protected</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <UserCheckIcon className="size-3 text-emerald-500" /> Claimed by Users
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.userOwnedCount}</div>
          <div className="text-[10px] text-muted-foreground">Associated with account</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
            <LaptopIcon className="size-3 text-muted-foreground" /> Anonymous / Device
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.anonymousCount}</div>
          <div className="text-[10px] text-muted-foreground">Ephemeral client sessions</div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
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
              User Claimed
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
        </div>
      </div>

      {/* Endpoints Table / List */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
          <span>Platform Endpoints ({filteredEndpoints.length})</span>
          <span>Showing fleet inventory</span>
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

              return (
                <div key={ep.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-muted/20 transition">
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

                  <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                    <span className="text-[11px] text-muted-foreground">
                      Created {new Date(ep.created_at).toLocaleDateString()}
                    </span>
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
