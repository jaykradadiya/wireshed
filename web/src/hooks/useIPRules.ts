import useSWR from 'swr'
import { getIPRules, replaceIPRules } from '../lib/api'
import type { IPRule } from '../types'

export function useIPRules(endpointId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    endpointId ? ['ip-rules', endpointId] : null,
    () => getIPRules(endpointId as string),
    { revalidateOnFocus: true },
  )

  async function replace(rules: { cidr: string; action: 'allow' | 'block' }[]) {
    if (!endpointId) throw new Error('no endpoint selected')
    const result = await replaceIPRules(endpointId, rules)
    await mutate()
    return result
  }

  return {
    rules: (data ?? []) as IPRule[],
    error,
    isLoading,
    mutate,
    replace,
  }
}
