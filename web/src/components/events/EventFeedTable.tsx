import { useEffect, useState } from 'react'
import { InboxIcon, Loader2Icon } from 'lucide-react'
import type { ForwardingStatus, WebhookEventView } from '../../types'
import {
  attemptCapHint,
  displayForwardStatus,
  forwardLooksFailed,
  isInspectOnlyError,
} from '../../lib/forwarding'
import { formatRelativeTime } from '../../lib/relativeTime'
import { methodBadgeClass, statusBadgeClass } from '../../lib/requestInspect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

type Props = {
  events: readonly WebhookEventView[]
  selectedId: string | null
  onSelect: (id: string) => void
  canReplay: boolean
  replayReason: string
  replayingId?: string | null
  onReplay: (id: string) => void
  onRemove: (id: string) => void
  flashingIds: ReadonlySet<string>
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
}

const TICK_MS = 1000

function shortId(id: string): string {
  if (id.length <= 8) return id
  return id.slice(-8)
}


function statusTone(
  status: number | null,
  forwarding: ForwardingStatus,
): 'ok' | 'warn' | 'fail' | 'muted' {
  if (status !== null) {
    if (status >= 500) return 'fail'
    if (status >= 400) return 'warn'
    if (status >= 200 && status < 300) return 'ok'
    return 'muted'
  }
  switch (forwarding) {
    case 'FAILED':
      return 'fail'
    case 'FORWARDING':
    case 'QUEUED':
      return 'warn'
    case 'FORWARDED':
      return 'ok'
    default:
      return 'muted'
  }
}

function isFailure(
  status: number | null,
  forwarding: ForwardingStatus,
  attemptCount: number,
  lastError: string | null | undefined,
): boolean {
  if (status !== null && status >= 400) return true
  return forwardLooksFailed(forwarding, attemptCount, lastError, status)
}

export function EventFeedTable({
  events,
  selectedId,
  onSelect,
  canReplay,
  replayReason,
  replayingId = null,
  onReplay,
  onRemove,
  flashingIds,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="flex h-full min-h-0 flex-col border-r border-border bg-card">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2">
        <h2 className="m-0 text-sm font-semibold text-foreground">Messages</h2>
        <Badge variant="secondary" className="h-4.5 px-1.5 font-mono text-[10px] tabular-nums">
          {events.length}
        </Badge>
      </div>
      {events.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground shadow-xs">
            <InboxIcon className="size-4.5" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-foreground">No messages yet</p>
            <p className="text-[11px] text-muted-foreground max-w-xs">
              Waiting for the first request. Use Send Test to inject one.
            </p>
          </div>
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <ul className="m-0 list-none p-0">
            {events.map((row) => {
              const active = row.event.id === selectedId
              const forwardStatus = displayForwardStatus(
                row.event.forwarding_status,
                row.event.attempt_count,
                row.event.last_error,
              )
              const failed = isFailure(
                row.status_code,
                row.event.forwarding_status,
                row.event.attempt_count,
                row.event.last_error,
              )
              const flashing = flashingIds.has(row.event.id)
              const statusLabel =
                row.status_code !== null
                  ? String(row.status_code)
                  : forwardStatus
              const tone = statusTone(row.status_code, forwardStatus)
              const capHint = attemptCapHint(
                row.event.attempt_count,
                row.event.forwarding_status,
              )
              const replayTip = canReplay
                ? capHint
                  ? `${replayReason}. ${capHint}`
                  : replayReason
                : replayReason
              return (
                <li key={row.event.id} className="border-b border-border/60">
                  <div
                    className={cn(
                      'flex flex-col gap-2 border-l-2 px-2.5 py-2 transition-colors duration-500',
                      active
                        ? failed
                          ? 'border-l-destructive bg-destructive/10'
                          : 'border-l-foreground bg-muted'
                        : failed
                          ? 'border-l-destructive/70 bg-destructive/5 hover:bg-destructive/10'
                          : flashing
                            ? 'border-l-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/15'
                            : 'border-l-transparent hover:bg-muted/50',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(row.event.id)}
                      className="min-w-0 w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider border leading-none',
                            methodBadgeClass(row.event.method),
                          )}
                        >
                          {row.event.method}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            'max-w-[7.5rem] shrink truncate rounded-md font-mono text-[11px] border',
                            statusBadgeClass(row.status_code, tone),
                          )}
                        >
                          {statusLabel}
                        </Badge>
                        <span className="min-w-0 truncate font-mono text-xs text-foreground">
                          {shortId(row.event.id)}
                        </span>
                      </div>
                      <div
                        className={cn(
                          'mt-1 flex min-w-0 items-center gap-1.5 text-[11px]',
                          failed && !isInspectOnlyError(row.event.last_error)
                            ? 'text-destructive'
                            : 'text-muted-foreground',
                        )}
                      >
                        <span
                          className="shrink-0 font-mono text-[11px] tabular-nums"
                          title={new Date(row.event.received_at).toLocaleString()}
                        >
                          {formatRelativeTime(row.event.received_at, nowMs)}
                        </span>
                        {row.event.last_error ? (
                          <>
                            <span className="shrink-0">·</span>
                            <span
                              className={cn(
                                'min-w-0 truncate font-mono text-[10px]',
                                isInspectOnlyError(row.event.last_error)
                                   ? 'text-muted-foreground'
                                  : 'text-destructive',
                              )}
                              title={row.event.last_error}
                            >
                              {row.event.last_error}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center gap-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={!canReplay || replayingId === row.event.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              onReplay(row.event.id)
                            }}
                            className="cursor-pointer gap-1 transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            {replayingId === row.event.id ? (
                              <>
                                <Loader2Icon className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                                <span>Replaying…</span>
                              </>
                            ) : (
                              'Replay'
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{replayingId === row.event.id ? 'Replaying to forward target…' : replayTip}</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              onRemove(row.event.id)
                            }}
                            className="cursor-pointer text-muted-foreground transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            Remove
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Delete this message</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {hasMore ? (
            <div className="border-t border-border p-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={loadingMore}
                onClick={() => onLoadMore?.()}
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          ) : null}
        </ScrollArea>
      )}
    </div>
  )
}
