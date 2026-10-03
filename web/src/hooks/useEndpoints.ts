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

export function useEndpoints(scope?: { workspaceId?: string }) {
  const { data, error, isLoading, mutate } = useSWR(
    ['endpoints', scope?.workspaceId],
    () => listEndpoints(scope),
    { refreshInterval: 5000 },
  )

  async function create(input: {
    name: string
    slug?: string
    forward_to?: string
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
    workspace_id?: string
  }) {
    const result = await createEndpoint(input)
    await mutate()
    return result
  }

  async function update(
    id: string,
    input: {
      name?: string
      forward_to?: string
      is_active?: boolean
      visibility?: 'public' | 'private'
      custom_response_code?: number
      custom_response_body?: string
      is_paused?: boolean
      maintenance_reason?: string
      max_body_bytes?: number
      rate_limit_per_minute?: number
      response_mode?: 'immediate' | 'wait_for_forward'
      retention_hours?: number
      max_stored_events?: number
      retry_max_attempts?: number
      retry_window_hours?: number
      retry_initial_delay_seconds?: number
      retry_backoff_multiplier?: number
      strict_ordering?: boolean
      delivery_receiver_user_id?: string
    },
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
