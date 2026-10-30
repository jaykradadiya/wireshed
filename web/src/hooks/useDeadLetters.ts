import useSWR from 'swr'
import { discardDeadLetters, listDeadLetters, requeueDeadLetters } from '../lib/api'

export function useDeadLetters(slug: string | null, opts?: { limit?: number; offset?: number }) {
  const { data, error, isLoading, mutate } = useSWR(
    slug ? ['dead-letters', slug, opts?.limit, opts?.offset] : null,
    () => listDeadLetters(slug as string, opts),
    { revalidateOnFocus: true },
  )

  async function discard(eventIds?: string[]) {
    if (!slug) throw new Error('no endpoint selected')
    const result = await discardDeadLetters(slug, eventIds)
    await mutate()
    return result
  }

  async function requeue(eventIds?: string[]) {
    if (!slug) throw new Error('no endpoint selected')
    const result = await requeueDeadLetters(slug, eventIds)
    await mutate()
    return result
  }

  return {
    events: data?.events ?? [],
    total: data?.total ?? 0,
    error,
    isLoading,
    mutate,
    discard,
    requeue,
  }
}
