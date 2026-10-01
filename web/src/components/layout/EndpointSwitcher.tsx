import { useMemo, useRef, useState, useEffect } from 'react'
import {
  CheckIcon,
  ChevronDownIcon,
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

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-8 min-w-0 max-w-xs flex-1 items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-mono transition-colors hover:bg-accent/50 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <div className="flex min-w-0 items-center gap-1.5 truncate">
            {activeEndpoint ? (
              <>
                <span className="font-semibold text-foreground truncate max-w-[120px]">
                  {activeEndpoint.name}
                </span>
                <span className="text-[10px] text-muted-foreground truncate max-w-[100px]">
                  /h/{activeEndpoint.slug}
                </span>
                {activeEndpoint.visibility === 'private' ? (
                  <LockIcon className="size-3 text-muted-foreground shrink-0" />
                ) : null}
              </>
            ) : (
              <span className="text-muted-foreground">Select endpoint</span>
            )}
          </div>
          <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground opacity-70" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-80 max-w-[calc(100vw-2rem)] overflow-x-hidden p-2 sm:w-96">
        <div className="relative mb-2 px-1">
          <SearchIcon className="absolute left-3 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            placeholder="Search or paste slug/URL..."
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
            <button
              type="button"
              onClick={() => void handleQuickOpen()}
              disabled={quickOpening}
              className="flex w-full items-center justify-between rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <div className="flex items-center gap-1.5 truncate">
                <GlobeIcon className="size-3.5 shrink-0" />
                <span className="truncate">
                  {quickOpening ? 'Resolving...' : `Open "${extractedSlug}"`}
                </span>
              </div>
              <Badge variant="outline" className="h-4 border-emerald-500/40 text-[9px]">
                Enter ↵
              </Badge>
            </button>
          </div>
        ) : null}

        <div className="max-h-60 overflow-y-auto overflow-x-hidden space-y-2">
          {filteredMy.length > 0 ? (
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>My Webhooks</span>
                <span className="font-mono text-[9px]">{filteredMy.length}</span>
              </DropdownMenuLabel>
              {filteredMy.map((ep) => {
                const isSelected = ep.id === activeId
                return (
                  <DropdownMenuItem
                    key={ep.id}
                    onClick={() => {
                      onSelect(ep.id)
                      setOpen(false)
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2 overflow-hidden px-2 py-1.5 text-xs font-mono"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                      {isSelected ? (
                        <CheckIcon className="size-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <div className="size-3.5 shrink-0" />
                      )}
                      <span className="font-medium text-foreground truncate shrink-0 max-w-[100px] sm:max-w-[120px]">
                        {ep.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground truncate min-w-0 flex-1">
                        /h/{ep.slug}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {ep.visibility === 'private' ? (
                        <Badge variant="destructive" className="h-4 px-1 text-[9px] uppercase font-mono">
                          Private
                        </Badge>
                      ) : null}
                      {ep.forward_to ? (
                        <Badge variant="outline" className="h-4 px-1 text-[9px] font-mono text-emerald-600">
                          Fwd
                        </Badge>
                      ) : null}
                    </div>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          ) : null}

          {filteredShared.length > 0 ? (
            <DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span className="flex items-center gap-1">
                  <GlobeIcon className="size-3 text-emerald-600" />
                  Shared & Public
                </span>
                <span className="font-mono text-[9px]">{filteredShared.length}</span>
              </DropdownMenuLabel>
              {filteredShared.map((ep) => {
                const isSelected = ep.id === activeId
                return (
                  <DropdownMenuItem
                    key={ep.id}
                    onClick={() => {
                      onSelect(ep.id)
                      setOpen(false)
                    }}
                    className="group flex cursor-pointer items-center justify-between gap-2 overflow-hidden px-2 py-1.5 text-xs font-mono"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                      {isSelected ? (
                        <CheckIcon className="size-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <div className="size-3.5 shrink-0" />
                      )}
                      <span className="font-medium text-foreground truncate shrink-0 max-w-[100px] sm:max-w-[120px]">
                        {ep.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground truncate min-w-0 flex-1">
                        /h/{ep.slug}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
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
                          className="size-4 p-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                          title="Remove from switcher"
                        >
                          <XIcon className="size-3" />
                        </Button>
                      ) : null}
                    </div>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          ) : null}

          {filteredMy.length === 0 && filteredShared.length === 0 && !showQuickOpen ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              No matching webhooks found
            </div>
          ) : null}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
