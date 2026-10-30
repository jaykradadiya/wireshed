import useSWR from 'swr'
import {
  createWorkspaceToken,
  listWorkspaceTokens,
  revokeWorkspaceToken,
} from '../lib/api'
import type { WorkspaceApiToken, WorkspaceTokenScope } from '../types'

export function useWorkspaceTokens(workspaceId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    workspaceId ? ['workspace-tokens', workspaceId] : null,
    () => listWorkspaceTokens(workspaceId as string),
    { revalidateOnFocus: true },
  )

  async function createToken(input: {
    name: string
    scopes: WorkspaceTokenScope[]
    endpoint_ids?: string[]
  }) {
    if (!workspaceId) throw new Error('no workspace selected')
    const result = await createWorkspaceToken(workspaceId, input)
    await mutate()
    return result
  }

  async function revokeToken(tokenId: string) {
    await revokeWorkspaceToken(tokenId)
    await mutate()
  }

  return {
    tokens: (data ?? []) as WorkspaceApiToken[],
    error,
    isLoading,
    mutate,
    createToken,
    revokeToken,
  }
}

