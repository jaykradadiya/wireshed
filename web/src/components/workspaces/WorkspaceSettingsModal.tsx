import { useMemo, useState } from 'react'
import { useOrgMembers } from '../../hooks/useOrganizations'
import { useWorkspaceMembers } from '../../hooks/useWorkspaceMembers'
import type { WorkspaceRole } from '../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Props = {
  open: boolean
  workspaceId: string
  workspaceName: string
  organizationId: string
  currentUserId: string | null
  onClose: () => void
}

const ROLE_HELP: Record<WorkspaceRole, string> = {
  admin: 'Manage workspace members, tokens, and endpoints.',
  developer: 'Create and manage endpoints in this workspace.',
  viewer: 'Read-only access to workspace endpoints and events.',
}

export function WorkspaceSettingsModal({
  open,
  workspaceId,
  workspaceName,
  organizationId,
  currentUserId,
  onClose,
}: Props) {
  const { members, setRole, add, remove } = useWorkspaceMembers(workspaceId)
  const { members: orgMembers } = useOrgMembers(organizationId)

  const myOrgRole = useMemo(
    () => orgMembers.find((m) => m.user_id === currentUserId)?.role ?? null,
    [orgMembers, currentUserId],
  )
  const myWorkspaceRole = useMemo(
    () => members.find((m) => m.user_id === currentUserId)?.role ?? null,
    [members, currentUserId],
  )
  const canManageMembers =
    myOrgRole === 'owner' || myOrgRole === 'admin' || myWorkspaceRole === 'admin'

  const addableMembers = useMemo(() => {
    const inWorkspace = new Set(members.map((m) => m.user_id))
    return orgMembers.filter((m) => !inWorkspace.has(m.user_id))
  }, [members, orgMembers])

  const [addUserId, setAddUserId] = useState('')
  const [addRole, setAddRole] = useState<WorkspaceRole>('developer')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>, ok: string) {
    setError(null)
    setStatus(null)
    try {
      await action()
      setStatus(ok)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Workspace settings</DialogTitle>
          <DialogDescription>
            {workspaceName}
            <span className="mt-1 block text-xs text-muted-foreground">
              Manage who can access this workspace and their roles. Organization owners and admins
              always have full access.
            </span>
          </DialogDescription>
        </DialogHeader>

        {error ? <div className="rounded bg-destructive/15 p-2 text-xs text-destructive">{error}</div> : null}
        {status ? <div className="rounded bg-emerald-500/10 p-2 text-xs text-emerald-600">{status}</div> : null}

        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {canManageMembers
              ? 'Add teammates from your organization and set per-workspace roles.'
              : 'You can view workspace members. Only workspace admins or org owners/admins can make changes.'}
          </p>

          <div className="divide-y divide-border rounded border border-border">
            {members.map((m) => {
              const orgMember = orgMembers.find((o) => o.user_id === m.user_id)
              const isSelf = m.user_id === currentUserId
              const isProtected = orgMember?.role === 'owner' || orgMember?.role === 'admin'
              const editable = canManageMembers && !isSelf && !isProtected
              return (
                <div key={m.user_id} className="flex items-center justify-between gap-3 p-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="truncate">{m.email}</span>
                      {isSelf ? (
                        <Badge variant="secondary" className="text-[10px]">
                          You
                        </Badge>
                      ) : null}
                      {isProtected ? (
                        <Badge variant="outline" className="text-[10px]">
                          Org {orgMember?.role}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{ROLE_HELP[m.role]}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {editable ? (
                      <>
                        <Select
                          value={m.role}
                          onValueChange={(val) => {
                            if (!val) return
                            void run(async () => {
                              await setRole(m.user_id, val as WorkspaceRole)
                            }, 'Role updated')
                          }}
                        >
                          <SelectTrigger className="h-8 w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="developer">Developer</SelectItem>
                            <SelectItem value="viewer">Viewer</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-[11px]"
                          onClick={() =>
                            void run(async () => {
                              await remove(m.user_id)
                            }, 'Member removed from workspace')
                          }
                        >
                          Remove
                        </Button>
                      </>
                    ) : (
                      <Badge variant="outline" className="capitalize">
                        {m.role}
                      </Badge>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {canManageMembers && addableMembers.length > 0 ? (
            <FieldGroup className="gap-3 border-t border-border pt-3">
              <Field>
                <FieldLabel>Add team member</FieldLabel>
                <Select value={addUserId} onValueChange={setAddUserId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select organization member" />
                  </SelectTrigger>
                  <SelectContent>
                    {addableMembers.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>Only organization members can be added to a workspace.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel>Role</FieldLabel>
                <Select value={addRole} onValueChange={(v) => setAddRole(v as WorkspaceRole)}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="developer">Developer</SelectItem>
                    <SelectItem value="viewer">Viewer</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>{ROLE_HELP[addRole]}</FieldDescription>
              </Field>
              <Button
                type="button"
                size="sm"
                className="w-fit"
                disabled={!addUserId}
                onClick={() =>
                  void run(async () => {
                    await add(addUserId, addRole)
                    setAddUserId('')
                  }, 'Member added to workspace')
                }
              >
                Add member
              </Button>
            </FieldGroup>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
