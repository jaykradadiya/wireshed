import { useEffect, useRef, useState } from 'react'
import type { WebhookEventView } from '../../types'
import { EventFeedTable } from './EventFeedTable'
import { PayloadInspector } from './PayloadInspector'

type Props = {
  events: readonly WebhookEventView[]
  eventsLoading?: boolean
  detailLoading?: boolean
  selectedId: string | null
  onSelectEvent: (id: string) => void
  canReplay: boolean
  onReplay: (eventId: string) => void
  feedKey: string | null
}

const FLASH_MS = 1800

export function LiveEventView({
  events,
  eventsLoading,
  detailLoading,
  selectedId,
  onSelectEvent,
  canReplay,
  onReplay,
  feedKey,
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
      <section className="w-[320px] min-w-[280px] shrink-0 overflow-hidden">
        {eventsLoading && events.length === 0 ? (
          <div className="border-r border-zinc-200 bg-white px-3 py-6 text-sm text-zinc-500">
            Loading messages…
          </div>
        ) : (
          <EventFeedTable
            events={events}
            selectedId={localSelected}
            onSelect={handleSelect}
            canReplay={canReplay}
            onReplay={onReplay}
            flashingIds={flashingIds}
          />
        )}
      </section>
      <section className="min-w-0 flex-1 overflow-hidden">
        <PayloadInspector
          item={selected}
          loading={detailLoading}
          canReplay={canReplay}
          onReplay={() => {
            if (localSelected) onReplay(localSelected)
          }}
        />
      </section>
    </div>
  )
}
