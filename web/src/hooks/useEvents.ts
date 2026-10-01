import { useCallback, useEffect, useState } from 'react'
import useSWR from 'swr'
import { getEvent, listEvents, deleteEvent, replayEvent, sendTest } from '../lib/api'
import type { EventDetail, ForwardingStatus, WebhookEvent } from '../types'

export function useEvents(slug: string | null) {
  const key = slug ? `events:${slug}` : null
  const { data, error, isLoading, mutate } = useSWR(
    key,
    () => listEvents(slug as string),
    { refreshInterval: 4000 },
  )

  const applyUpdate = useCallback(
    (patch: {
      event_id: string
      forwarding_status: ForwardingStatus
      attempt_count: number
      forwarded_at?: string | null
      last_error?: string | null
    }) => {
      void mutate((current) => {
        if (!current) return current
        return current.map((ev) =>
          ev.id === patch.event_id
            ? {
                ...ev,
                forwarding_status: patch.forwarding_status,
                attempt_count: patch.attempt_count,
                forwarded_at: patch.forwarded_at ?? ev.forwarded_at,
                last_error: patch.last_error ?? ev.last_error,
              }
            : ev,
        )
      }, false)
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

  async function test() {
    if (!slug) {
      throw new Error('no endpoint selected')
    }
    const result = await sendTest(slug)
    await mutate()
    return result
  }

  async function replay(id: string) {
    await replayEvent(id)
    await mutate()
  }

  async function remove(id: string) {
    await deleteEvent(id)
    await mutate(
      (current) => (current ? current.filter((ev) => ev.id !== id) : current),
      false,
    )
  }

  return {
    events: data ?? [],
    error,
    isLoading,
    mutate,
    applyUpdate,
    prepend,
    test,
    replay,
    remove,
  }
}

export function useEventDetail(id: string | null) {
  const [detail, setDetail] = useState<EventDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!id) {
      setDetail(null)
      return
    }
    let cancelled = false
    setLoading(true)
    void getEvent(id)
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
    return () => {
      cancelled = true
    }
  }, [id])

  return {
    detail,
    error,
    loading,
    reload: async () => {
      if (!id) return
      const d = await getEvent(id)
      setDetail(d)
    },
  }
}
