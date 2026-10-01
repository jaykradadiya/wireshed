import useSWR from 'swr'
import {
  createEndpoint,
  deleteEndpoint,
  getAdminKey,
  listEndpoints,
  patchEndpoint,
  setAdminKey,
} from '../lib/api'
import type { Endpoint } from '../types'

export function useEndpoints() {
  const { data, error, isLoading, mutate } = useSWR('endpoints', listEndpoints, {
    refreshInterval: 5000,
  })

  async function create(input: { name: string; slug?: string; forward_to?: string }) {
    const result = await createEndpoint(input)
    await mutate()
    return result
  }

  async function update(
    id: string,
    input: { name?: string; forward_to?: string; is_active?: boolean },
  ) {
    const result = await patchEndpoint(id, input)
    await mutate()
    return result
  }

  async function remove(id: string) {
    await deleteEndpoint(id)
    await mutate()
  }

  function saveAdminKey(key: string) {
    setAdminKey(key)
    void mutate()
  }

  return {
    endpoints: (data ?? []) as Endpoint[],
    error,
    isLoading,
    create,
    update,
    remove,
    mutate,
    adminKey: getAdminKey(),
    saveAdminKey,
  }
}
