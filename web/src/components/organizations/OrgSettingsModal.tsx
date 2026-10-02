import { useMemo, useState } from 'react'
import { useAuditLog } from '../../hooks/useAuditLog'
import { useOrganizations, useOrgMembers } from '../../hooks/useOrganizations'
import type { OrgRole } from '../../types'
import { inviteLink } from '../../lib/invite'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CopyButton } from '../ui/CopyButton'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Props = {
  open: boolean
  orgId: string
  currentUserId: string | null
  onClose: () => void
}

const ROLE_HELP: Record<OrgRole, string> = {
  owner: 'Full control, including Danger Zone. Change via Transfer ownership.',
  admin: 'Manage members, invites, and endpoints.',
  developer: 'Create and manage endpoints; cannot change members.',
  viewer: 'Read-only access to org endpoints and events.',
}

export function OrgSettingsModal({ open, orgId, currentUserId, onClose }: Props) {
  const { organizations, disable, restore, transfer } = useOrganizations()
  const { members, setRole, invite } = useOrgMembers(orgId)
  const { entries: auditEntries } = useAuditLog(orgId)

  const org = useMemo(() => organizations.find((o) => o.id === orgId) ?? null, [organizations, orgId])
  const myRole = useMemo(
    () => members.find((m) => m.user_id === currentUserId)?.role ?? null,
    [members, currentUserId],
  )
  const canManageMembers = myRole === 'owner' || myRole === 'admin'

  const [tab, setTab] = useState('members')
  const [inviteRole, setInviteRole] = useState<OrgRole>('developer')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [transferUserId, setTransferUserId] = useState('')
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Organization settings</DialogTitle>
          <DialogDescription>
            {org?.name ?? orgId}
            {org && !org.is_active ? (
              <Badge variant="destructive" className="ml-2">
                Disabled
              </Badge>
            ) : null}
            <span className="mt-1 block text-xs text-muted-foreground">
              Invite teammates, set roles, and transfer ownership. You cannot change your own role.
            </span>
          </DialogDescription>
        </DialogHeader>

        {error ? <div className="rounded bg-destructive/15 p-2 text-xs text-destructive">{error}</div> : null}
        {status ? <div className="rounded bg-emerald-500/10 p-2 text-xs text-emerald-600">{status}</div> : null}
        {inviteUrl ? (
          <div className="flex items-center gap-2 rounded border border-border p-2 text-xs">
            <span className="shrink-0">Invite link:</span>
            <code className="min-w-0 flex-1 truncate font-mono">{inviteUrl}</code>
            <CopyButton value={inviteUrl} />
          </div>
        ) : null}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex h-auto w-full flex-wrap gap-1">
            <TabsTrigger value="members" className="text-xs">
              Members
            </TabsTrigger>
            <TabsTrigger value="invitations" className="text-xs">
              Invitations
            </TabsTrigger>
            <TabsTrigger value="audit" className="text-xs">
              Audit Log
            </TabsTrigger>
            <TabsTrigger value="danger" className="text-xs">
              Danger Zone
            </TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">
              {canManageMembers
                ? 'Owners/admins can change other members’ roles. Owner role only changes via Transfer ownership.'
                : 'You can view members. Only owners and admins can change roles.'}
            </p>
            <div className="divide-y divide-border rounded border border-border">
              {members.map((m) => {
                const isSelf = m.user_id === currentUserId
                const isOwner = m.role === 'owner'
                const editable = canManageMembers && !isSelf && !isOwner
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
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">{ROLE_HELP[m.role]}</div>
                    </div>
                    {editable ? (
                      <Select
                        value={m.role}
                        onValueChange={(val) => {
                          if (!val) return
                          void run(async () => {
                            await setRole(m.user_id, val as OrgRole)
                          }, 'Role updated')
                        }}
                      >
                        <SelectTrigger className="h-8 w-32 shrink-0">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="developer">Developer</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline" className="shrink-0 capitalize">
                        {m.role}
                      </Badge>
                    )}
                  </div>
                )
              })}
            </div>
          </TabsContent>

          <TabsContent value="invitations" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">
              Create a one-time link for a specific email. The invitee must sign in with that email, then the
              link joins them automatically.
            </p>
            {canManageMembers ? (
              <FieldGroup className="gap-3">
                <Field>
                  <FieldLabel>Email</FieldLabel>
                  <Input
                    type="email"
                    className="text-xs"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="invitee@example.com"
                    autoComplete="off"
                  />
                  <FieldDescription>Must match the account that will open the invite link.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel>Role</FieldLabel>
                  <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as OrgRole)}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="developer">Developer</SelectItem>
                      <SelectItem value="viewer">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>{ROLE_HELP[inviteRole]}</FieldDescription>
                </Field>
                <Button
                  type="button"
                  size="sm"
                  className="w-fit"
                  disabled={!inviteEmail.trim()}
                  onClick={() =>
                    void run(async () => {
                      const result = await invite(inviteRole, inviteEmail.trim())
                      setInviteUrl(inviteLink(result.token))
                      setInviteEmail('')
                    }, 'Invitation link ready — copy and send it')
                  }
                >
                  Create invite link
                </Button>
              </FieldGroup>
            ) : (
              <p className="text-xs text-muted-foreground">Only owners and admins can create invites.</p>
            )}
          </TabsContent>

          <TabsContent value="audit" className="space-y-2 pt-3">
            <p className="text-xs text-muted-foreground">Recent org actions (invites, role changes, transfers).</p>
            <div className="max-h-72 overflow-y-auto divide-y divide-border rounded border border-border">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="p-2 text-xs">
                  <div className="font-medium">{entry.action}</div>
                  <div className="text-muted-foreground">
                    {entry.actor_email ?? entry.actor_user_id ?? 'system'} · {entry.resource_type}
                    {entry.resource_id ? ` · ${entry.resource_id.slice(0, 8)}` : ''} ·{' '}
                    {new Date(entry.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
              {auditEntries.length === 0 ? (
                <div className="p-3 text-center text-xs text-muted-foreground">No audit entries</div>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent value="danger" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">Owner-only actions. Prefer transfer over demoting yourself.</p>
            <div className="space-y-2 rounded border border-destructive/40 p-3">
              <div className="text-sm font-semibold text-destructive">Disable / restore</div>
              <p className="text-[11px] text-muted-foreground">
                Disabling blocks org activity until restored. Does not delete data.
              </p>
              {org?.is_active ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={myRole !== 'owner'}
                  onClick={() =>
                    void run(async () => {
                      await disable(orgId)
                    }, 'Organization disabled')
                  }
                >
                  Disable organization
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={myRole !== 'owner'}
                  onClick={() =>
                    void run(async () => {
                      await restore(orgId)
                    }, 'Organization restored')
                  }
                >
                  Restore organization
                </Button>
              )}
            </div>
            <div className="space-y-2 rounded border border-border p-3">
              <div className="text-sm font-semibold">Transfer ownership</div>
              <p className="text-[11px] text-muted-foreground">
                Makes another member the owner; you become admin. This is how ownership changes.
              </p>
              <Label className="text-xs">New owner</Label>
              <Select
                value={transferUserId || undefined}
                onValueChange={setTransferUserId}
                disabled={myRole !== 'owner'}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {members
                    .filter((m) => m.role !== 'owner')
                    .map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.email}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={myRole !== 'owner' || !transferUserId}
                onClick={() =>
                  void run(async () => {
                    await transfer(orgId, transferUserId)
                    setTransferUserId('')
                  }, 'Ownership transferred')
                }
              >
                Transfer
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
