import useSWR from 'swr'
import {
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  updateWorkspace,
} from '../lib/api'
import type { Workspace } from '../types'

export function useWorkspaces(orgId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    orgId ? ['workspaces', orgId] : null,
    () => listWorkspaces(orgId as string),
    {
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    },
  )

  async function create(name: string) {
    if (!orgId) throw new Error('no organization selected')
    const result = await createWorkspace(orgId, name)
    await mutate()
    return result
  }

  async function update(workspaceId: string, input: { name?: string; retention_hours?: number; clear_retention?: boolean }) {
    const result = await updateWorkspace(workspaceId, input)
    await mutate()
    return result
  }

  async function remove(workspaceId: string) {
    await deleteWorkspace(workspaceId)
    await mutate()
  }

  return {
    workspaces: (data ?? []) as Workspace[],
    error,
    isLoading,
    mutate,
    create,
    update,
    remove,
  }
}

