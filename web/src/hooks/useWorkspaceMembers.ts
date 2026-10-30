import useSWR from 'swr'
import {
  addWorkspaceMember,
  listWorkspaceMembers,
  removeWorkspaceMember,
  setWorkspaceMemberRole,
} from '../lib/api'
import type { WorkspaceMember, WorkspaceRole } from '../types'

export function useWorkspaceMembers(workspaceId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    workspaceId ? ['workspace-members', workspaceId] : null,
    () => listWorkspaceMembers(workspaceId as string),
    { revalidateOnFocus: true },
  )

  async function setRole(userId: string, role: WorkspaceRole) {
    if (!workspaceId) return
    await setWorkspaceMemberRole(workspaceId, userId, role)
    await mutate()
  }

  async function add(userId: string, role: WorkspaceRole) {
    if (!workspaceId) throw new Error('no workspace selected')
    const result = await addWorkspaceMember(workspaceId, userId, role)
    await mutate()
    return result
  }

  async function remove(userId: string) {
    if (!workspaceId) return
    await removeWorkspaceMember(workspaceId, userId)
    await mutate()
  }

  return {
    members: (data ?? []) as WorkspaceMember[],
    error,
    isLoading,
    mutate,
    setRole,
    add,
    remove,
  }
}
