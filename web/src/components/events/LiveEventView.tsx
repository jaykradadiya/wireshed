import { useEffect, useRef, useState } from 'react'
import type { WebhookEventView } from '../../types'
import { EventFeedTable } from './EventFeedTable'
import { PayloadInspector } from './PayloadInspector'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'

type Props = {
  events: readonly WebhookEventView[]
  eventsLoading?: boolean
  detailLoading?: boolean
  detailError?: string | null
  selectedId: string | null
  onSelectEvent: (id: string) => void
  canReplay: boolean
  replayReason: string
  onReplay: (eventId: string) => void
  onRemove: (eventId: string) => void
  feedKey: string | null
  replayingId?: string | null
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
}

const FLASH_MS = 1800
const FEED_DEFAULT_SIZE = '28%'
const FEED_MIN_SIZE = '260px'
const INSPECTOR_DEFAULT_SIZE = '72%'
const INSPECTOR_MIN_SIZE = '320px'

export function LiveEventView({
  events,
  eventsLoading,
  detailLoading,
  detailError,
  selectedId,
  onSelectEvent,
  canReplay,
  replayReason,
  onReplay,
  onRemove,
  feedKey,
  replayingId = null,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: Props) {
  const [localSelected, setLocalSelected] = useState<string | null>(selectedId)
  const [flashingIds, setFlashingIds] = useState<ReadonlySet<string>>(() => new Set())
  const knownIdsRef = useRef<Set<string> | null>(null)

  useEffect(() => {
    knownIdsRef.current = null
    setFlashingIds(new Set())
  }, [feedKey])

  useEffect(() => {
    setLocalSelected(selectedId)
  }, [selectedId])

  useEffect(() => {
    const currentIds = new Set(events.map((row) => row.event.id))
    if (knownIdsRef.current === null) {
      knownIdsRef.current = currentIds
      return
    }
    const fresh: string[] = []
    for (const id of currentIds) {
      if (!knownIdsRef.current.has(id)) fresh.push(id)
    }
    knownIdsRef.current = currentIds
    if (fresh.length === 0) return

    setFlashingIds((prev) => {
      const next = new Set(prev)
      for (const id of fresh) next.add(id)
      return next
    })

    const timer = window.setTimeout(() => {
      setFlashingIds((prev) => {
        const next = new Set(prev)
        for (const id of fresh) next.delete(id)
        return next
      })
    }, FLASH_MS)

    return () => window.clearTimeout(timer)
  }, [events])

  function handleSelect(id: string) {
    setLocalSelected(id)
    onSelectEvent(id)
  }

  const selected = events.find((row) => row.event.id === localSelected) ?? null

  return (
    <div className="flex min-h-0 flex-1">
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel
          id="messages-feed"
          defaultSize={FEED_DEFAULT_SIZE}
          minSize={FEED_MIN_SIZE}
          className="min-h-0"
        >
          {eventsLoading && events.length === 0 ? (
            <div className="border-r border-border bg-card px-3 py-6 text-sm text-muted-foreground">
              Loading messages…
            </div>
          ) : (
            <EventFeedTable
              events={events}
              selectedId={localSelected}
              onSelect={handleSelect}
              canReplay={canReplay}
              replayReason={replayReason}
              replayingId={replayingId}
              onReplay={onReplay}
              onRemove={onRemove}
              flashingIds={flashingIds}
              hasMore={hasMore}
              loadingMore={loadingMore}
              onLoadMore={onLoadMore}
            />
          )}
        </ResizablePanel>
        <ResizableHandle withHandle className="w-2" />
        <ResizablePanel
          id="payload-inspector"
          defaultSize={INSPECTOR_DEFAULT_SIZE}
          minSize={INSPECTOR_MIN_SIZE}
          className="min-h-0 overflow-hidden"
        >
          <PayloadInspector
            item={selected}
            loading={detailLoading}
            detailError={detailError}
            canReplay={canReplay}
            replayReason={replayReason}
            isReplaying={Boolean(replayingId && localSelected === replayingId)}
            onReplay={() => {
              if (localSelected) onReplay(localSelected)
            }}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
