import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import {
  EVENT_PAGE_SIZE,
  getEvent,
  listEvents,
  deleteEvent,
  replayEvent,
  sendTest,
} from '../lib/api'
import type { EventDetail, ForwardingStatus, WebhookEvent } from '../types'

export function useEvents(slug: string | null, connected = true) {
  const key = slug ? `events:${slug}` : null
  const [extra, setExtra] = useState<WebhookEvent[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const offsetRef = useRef(0)

  const { data, error, isLoading, mutate } = useSWR(
    key,
    async () => {
      const page = await listEvents(slug as string, {
        limit: EVENT_PAGE_SIZE,
        offset: 0,
      })
      return page
    },
    {
      refreshInterval: connected ? 0 : 45000,
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    },
  )

  useEffect(() => {
    setExtra([])
    offsetRef.current = 0
  }, [slug])

  useEffect(() => {
    if (!data) return
    if (extra.length === 0) {
      offsetRef.current = data.length
      setHasMore(data.length >= EVENT_PAGE_SIZE)
    }
  }, [data, extra.length])

  const events = (() => {
    const base = data ?? []
    if (extra.length === 0) return base
    const seen = new Set(base.map((e) => e.id))
    const merged = [...base]
    for (const ev of extra) {
      if (!seen.has(ev.id)) {
        seen.add(ev.id)
        merged.push(ev)
      }
    }
    return merged
  })()

  const applyUpdate = useCallback(
    (patch: {
      event_id: string
      forwarding_status: ForwardingStatus
      attempt_count: number
      forwarded_at?: string | null
      last_error?: string | null
    }) => {
      const patchOne = (ev: WebhookEvent): WebhookEvent =>
        ev.id === patch.event_id
          ? {
              ...ev,
              forwarding_status: patch.forwarding_status,
              attempt_count: patch.attempt_count,
              forwarded_at: patch.forwarded_at ?? ev.forwarded_at,
              last_error: patch.last_error ?? ev.last_error,
            }
          : ev
      let isNew = false
      void mutate((current) => {
        if (!current) return current
        const exists = current.some((ev) => ev.id === patch.event_id)
        if (!exists) {
          isNew = true
          return current
        }
        return current.map(patchOne)
      }, false).then(() => {
        if (isNew) {
          void mutate()
        }
      })
      setExtra((current) => current.map(patchOne))
    },
    [mutate],
  )

  const prepend = useCallback(
    (ev: WebhookEvent) => {
      void mutate((current) => {
        const list = current ?? []
        if (list.some((x) => x.id === ev.id)) return list
        return [ev, ...list]
      }, false)
    },
    [mutate],
  )

  async function loadMore() {
    if (!slug || loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const page = await listEvents(slug, {
        limit: EVENT_PAGE_SIZE,
        offset: offsetRef.current,
      })
      offsetRef.current += page.length
      setHasMore(page.length >= EVENT_PAGE_SIZE)
      setExtra((current) => {
        const seen = new Set([...(data ?? []), ...current].map((e) => e.id))
        const next = [...current]
        for (const ev of page) {
          if (!seen.has(ev.id)) {
            seen.add(ev.id)
            next.push(ev)
          }
        }
        return next
      })
    } finally {
      setLoadingMore(false)
    }
  }

  async function test() {
    if (!slug) {
      throw new Error('no endpoint selected')
    }
    const result = await sendTest(slug)
    await mutate()
    return result
  }

  async function replay(id: string) {
    await replayEvent(id, slug ?? undefined)
    await mutate()
  }

  async function remove(id: string) {
    await deleteEvent(id, slug ?? undefined)
    await mutate(
      (current) => (current ? current.filter((ev) => ev.id !== id) : current),
      false,
    )
    setExtra((current) => current.filter((ev) => ev.id !== id))
  }

  return {
    events,
    error,
    isLoading,
    mutate,
    applyUpdate,
    prepend,
    test,
    replay,
    remove,
    hasMore,
    loadingMore,
    loadMore,
  }
}

export function useEventDetail(id: string | null, slug?: string | null, connected = true) {
  const [detail, setDetail] = useState<EventDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    if (!id) return
    try {
      const d = await getEvent(id, slug ?? undefined)
      setDetail(d)
      setError(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'failed')
    }
  }, [id, slug])

  useEffect(() => {
    if (!id) {
      setDetail(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    void getEvent(id, slug ?? undefined)
      .then((d) => {
        if (!cancelled) {
          setDetail(d)
          setError(null)
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    let pollTimer: ReturnType<typeof setInterval> | null = null
    if (!connected) {
      pollTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return
        }
        void getEvent(id, slug ?? undefined)
          .then((d) => {
            if (!cancelled) {
              setDetail(d)
              setError(null)
            }
          })
          .catch(() => {})
      }, 45000)
    }

    return () => {
      cancelled = true
      if (pollTimer) clearInterval(pollTimer)
    }
  }, [id, slug, connected])

  return {
    detail,
    error,
    loading,
    reload,
  }
}
