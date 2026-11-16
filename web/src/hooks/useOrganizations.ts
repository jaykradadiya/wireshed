import useSWR from 'swr'
import {
  createInvitation,
  disableOrganization,
  listOrganizationMembers,
  listOrganizations,
  restoreOrganization,
  setOrganizationMemberRole,
  transferOwnership,
} from '../lib/api'
import type { Organization, OrgMember, OrgRole } from '../types'

export function useOrganizations() {
  const { data, error, isLoading, mutate } = useSWR('organizations', listOrganizations, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  })

  async function disable(orgId: string, reason?: string) {
    await disableOrganization(orgId, reason)
    await mutate()
  }

  async function restore(orgId: string, reason?: string) {
    await restoreOrganization(orgId, reason)
    await mutate()
  }

  async function transfer(orgId: string, newOwnerUserId: string, reason?: string) {
    await transferOwnership(orgId, newOwnerUserId, reason)
    await mutate()
  }

  return {
    organizations: (data ?? []) as Organization[],
    error,
    isLoading,
    mutate,
    disable,
    restore,
    transfer,
  }
}

export function useOrgMembers(orgId: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    orgId ? ['org-members', orgId] : null,
    () => listOrganizationMembers(orgId as string),
    { revalidateOnFocus: true },
  )

  async function setRole(userId: string, role: OrgRole, reason?: string) {
    if (!orgId) return
    await setOrganizationMemberRole(orgId, userId, role, reason)
    await mutate()
  }

  async function invite(role: OrgRole, email: string) {
    if (!orgId) throw new Error('no organization selected')
    const result = await createInvitation(orgId, role, email)
    await mutate()
    return result
  }

  return {
    members: (data ?? []) as OrgMember[],
    error,
    isLoading,
    mutate,
    setRole,
    invite,
  }
}
