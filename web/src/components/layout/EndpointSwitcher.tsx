import { useMemo, useRef, useState, useEffect, type ReactNode } from 'react'
import {
  CheckIcon,
  ChevronDownIcon,
  CornerDownLeftIcon,
  GlobeIcon,
  LockIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { getDeviceID } from '../../lib/auth'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  activeEndpoint: Endpoint | null
  user: User | null
  onSelect: (id: string) => void
  onQuickOpenSlug: (slug: string) => Promise<boolean>
  onRemoveShared?: (id: string) => void
}

export function EndpointSwitcher({
  endpoints,
  activeId,
  activeEndpoint,
  user,
  onSelect,
  onQuickOpenSlug,
  onRemoveShared,
}: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [quickOpening, setQuickOpening] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const deviceId = getDeviceID()

  const { myEndpoints, sharedEndpoints } = useMemo(() => {
    const my: Endpoint[] = []
    const shared: Endpoint[] = []

    for (const ep of endpoints) {
      if (user) {
        if (ep.user_id === user.id) {
          my.push(ep)
        } else if (!ep.user_id && ep.device_id && ep.device_id === deviceId) {
          my.push(ep)
        } else {
          shared.push(ep)
        }
      } else {
        if (!ep.user_id && ep.device_id && ep.device_id === deviceId) {
          my.push(ep)
        } else if (!ep.user_id && !ep.device_id) {
          my.push(ep)
        } else {
          shared.push(ep)
        }
      }
    }
    return { myEndpoints: my, sharedEndpoints: shared }
  }, [endpoints, user, deviceId])

  const filteredMy = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return myEndpoints
    return myEndpoints.filter(
      (ep) => ep.name.toLowerCase().includes(q) || ep.slug.toLowerCase().includes(q),
    )
  }, [myEndpoints, search])

  const filteredShared = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return sharedEndpoints
    return sharedEndpoints.filter(
      (ep) => ep.name.toLowerCase().includes(q) || ep.slug.toLowerCase().includes(q),
    )
  }, [sharedEndpoints, search])

  const extractedSlug = useMemo(() => {
    let clean = search.trim()
    const slugMatch =
      clean.match(/#\/e\/([a-zA-Z0-9_-]+)/) ||
      clean.match(/\/h\/([a-zA-Z0-9_-]+)/) ||
      clean.match(/\/e\/([a-zA-Z0-9_-]+)/)
    if (slugMatch) clean = slugMatch[1]
    return clean
  }, [search])

  const showQuickOpen = useMemo(() => {
    const q = extractedSlug.trim()
    if (q.length < 3) return false
    const matchMy = myEndpoints.some((ep) => ep.slug.toLowerCase() === q.toLowerCase())
    const matchShared = sharedEndpoints.some((ep) => ep.slug.toLowerCase() === q.toLowerCase())
    return !matchMy && !matchShared
  }, [extractedSlug, myEndpoints, sharedEndpoints])

  async function handleQuickOpen() {
    const q = search.trim()
    if (!q || quickOpening) return
    setQuickOpening(true)
    setErrorMsg(null)
    const success = await onQuickOpenSlug(q)
    setQuickOpening(false)
    if (success) {
      setSearch('')
      setErrorMsg(null)
      setOpen(false)
    } else {
      setErrorMsg('Webhook not found or private (403)')
    }
  }

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
    } else {
      setSearch('')
      setErrorMsg(null)
    }
  }, [open])

  const currentEndpoint = useMemo(() => {
    return (
      activeEndpoint ??
      endpoints.find((ep) => ep.id === activeId) ??
      (activeId ? null : endpoints[0] ?? null)
    )
  }, [activeEndpoint, endpoints, activeId])

  const displayName = currentEndpoint
    ? currentEndpoint.name?.trim() || currentEndpoint.slug
    : null

  function renderRow(ep: Endpoint, extra?: ReactNode) {
    const isSelected = ep.id === (activeId ?? currentEndpoint?.id)
    const rowDisplayName = ep.name?.trim() || ep.slug
    return (
      <DropdownMenuItem
        key={ep.id}
        onClick={() => {
          onSelect(ep.id)
          setOpen(false)
        }}
        title={`${rowDisplayName} (/h/${ep.slug})`}
        className="group flex cursor-pointer items-center justify-between gap-2 overflow-hidden px-2 py-1.5 text-xs font-mono"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          {isSelected ? (
            <CheckIcon className="size-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <div className="size-3.5 shrink-0" />
          )}
          <span className="font-medium text-foreground truncate min-w-0">
            {rowDisplayName}
          </span>
          <span className="text-[10px] text-muted-foreground truncate shrink-0 max-w-24 sm:max-w-28">
            /h/{ep.slug}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">{extra}</div>
      </DropdownMenuItem>
    )
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="xs"
          title={
            currentEndpoint
              ? `${displayName} (/h/${currentEndpoint.slug})`
              : 'Select endpoint'
          }
          className="h-7.5 min-w-0 max-w-44 sm:max-w-64 flex-1 cursor-pointer justify-between gap-1.5 rounded-full px-2.5 font-mono text-xs transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.99] focus-visible:ring-1 focus-visible:ring-ring"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-left">
            {currentEndpoint ? (
              <>
                <span className="font-semibold text-foreground truncate min-w-0">
                  {displayName}
                </span>
                {currentEndpoint.visibility === 'private' ? (
                  <LockIcon className="size-3 text-muted-foreground shrink-0" aria-hidden="true" />
                ) : null}
              </>
            ) : (
              <span className="text-muted-foreground truncate">Select endpoint</span>
            )}
          </div>
          <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground opacity-70" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-[360px] max-w-[calc(100vw-2rem)] overflow-x-hidden p-2 sm:w-[460px]">
        <div className="relative mb-2 px-1">
          <SearchIcon className="absolute left-3 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={searchInputRef}
            name="endpoint-search"
            aria-label="Search endpoints or paste slug"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search or paste slug/URL…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && showQuickOpen) {
                e.preventDefault()
                void handleQuickOpen()
              }
            }}
            className="h-8 pl-8 pr-2 font-mono text-xs"
          />
        </div>

        {errorMsg ? (
          <div className="mb-2 px-2 text-[11px] font-medium text-destructive">
            {errorMsg}
          </div>
        ) : null}

        {showQuickOpen ? (
          <div className="mb-2 px-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleQuickOpen()}
              disabled={quickOpening}
              className="h-auto w-full cursor-pointer justify-between rounded-md border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-normal text-emerald-700 transition-colors duration-150 hover:bg-emerald-500/20 hover:text-emerald-700 focus-visible:ring-1 focus-visible:ring-ring dark:text-emerald-400 dark:hover:text-emerald-400"
            >
              <div className="flex items-center gap-1.5 truncate">
                <GlobeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {quickOpening ? 'Resolving…' : `Open “${extractedSlug}”`}
                </span>
              </div>
              <Badge
                variant="outline"
                className="h-4 gap-1 border-emerald-500/40 bg-transparent px-1 font-mono text-[9px] text-emerald-700 dark:text-emerald-400"
              >
                <span>Enter</span>
                <CornerDownLeftIcon className="size-2.5" aria-hidden="true" />
              </Badge>
            </Button>
          </div>
        ) : null}

        <div className="max-h-60 overflow-y-auto overflow-x-hidden space-y-2">
          {filteredMy.length > 0 ? (
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>My Webhooks</span>
                <span className="font-mono text-[9px]">{filteredMy.length}</span>
              </DropdownMenuLabel>
              {filteredMy.map((ep) =>
                renderRow(
                  ep,
                  <>
                    {ep.visibility === 'private' ? (
                      <Badge variant="destructive" className="h-4 px-1 text-[9px] uppercase font-mono">
                        Private
                      </Badge>
                    ) : null}
                    {ep.forward_to ? (
                      <Badge variant="outline" className="h-4 px-1 text-[9px] font-mono border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        Fwd
                      </Badge>
                    ) : null}
                  </>,
                ),
              )}
            </DropdownMenuGroup>
          ) : null}

          {filteredShared.length > 0 ? (
            <DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span className="flex items-center gap-1">
                  <GlobeIcon className="size-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  Shared & Public
                </span>
                <span className="font-mono text-[9px]">{filteredShared.length}</span>
              </DropdownMenuLabel>
              {filteredShared.map((ep) =>
                renderRow(
                  ep,
                  <>
                    <Badge variant="outline" className="h-4 px-1 text-[9px] font-mono text-muted-foreground">
                      View Only
                    </Badge>
                    {onRemoveShared ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveShared(ep.id)
                        }}
                        className="size-4 p-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-destructive cursor-pointer transition-opacity duration-150 focus-visible:ring-1 focus-visible:ring-ring"
                        title="Remove from switcher"
                        aria-label="Remove from switcher"
                      >
                        <XIcon className="size-3" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </>,
                ),
              )}
            </DropdownMenuGroup>
          ) : null}

          {filteredMy.length === 0 && filteredShared.length === 0 && !showQuickOpen ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-6 text-center">
              <SearchIcon className="size-4 text-muted-foreground/60" aria-hidden="true" />
              <p className="text-xs font-medium text-foreground">No matching webhooks found</p>
              <p className="text-[11px] text-muted-foreground">Try a different name or paste a slug</p>
            </div>
          ) : null}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
