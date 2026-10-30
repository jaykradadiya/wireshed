import { useMemo, useState } from 'react'
import {
  AlertTriangleIcon,
  Building2Icon,
  CheckCircle2Icon,
  ScrollTextIcon,
  ShieldAlertIcon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react'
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20 shrink-0">
              <Building2Icon className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary ring-1 ring-primary/20">
                  Organization Governance
                </span>
              </div>
              <div className="flex items-center gap-2">
                <DialogTitle className="text-xl">Organization Settings</DialogTitle>
                {org && !org.is_active ? (
                  <Badge variant="destructive" className="text-[10px] uppercase font-semibold">
                    Disabled
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                    Active
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <DialogDescription className="pt-1 text-xs leading-relaxed">
            Workspace context: <span className="font-semibold text-foreground">{org?.name ?? orgId}</span>. Manage team privileges, generate invitation links, inspect security audits, and manage ownership.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangleIcon className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
        {status ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{status}</span>
          </div>
        ) : null}
        {inviteUrl ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
            <span className="font-medium text-foreground shrink-0">Invite link:</span>
            <code className="min-w-0 flex-1 truncate font-mono text-[11px] bg-background/80 px-2 py-1 rounded-lg border border-border/60">{inviteUrl}</code>
            <CopyButton value={inviteUrl} />
          </div>
        ) : null}

        <Tabs value={tab} onValueChange={setTab} className="pt-1">
          <TabsList className="grid h-10 w-full grid-cols-4 gap-1 rounded-xl bg-muted/60 p-1">
            <TabsTrigger value="members" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <UsersIcon className="size-3.5" /> Members
            </TabsTrigger>
            <TabsTrigger value="invitations" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <UserPlusIcon className="size-3.5" /> Invites
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <ScrollTextIcon className="size-3.5" /> Audit
            </TabsTrigger>
            <TabsTrigger value="danger" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer text-destructive data-[state=active]:text-destructive">
              <ShieldAlertIcon className="size-3.5" /> Danger
            </TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="space-y-3 pt-3 min-h-[360px]">
            <p className="text-xs text-muted-foreground leading-relaxed">
              {canManageMembers
                ? 'Owners and admins can configure member access tiers. Owner status can only be modified via explicit Transfer of Ownership.'
                : 'You have view permissions for this organization. Only owners and admins may edit member roles.'}
            </p>
            <div className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/60 overflow-hidden shadow-xs">
              {members.map((m) => {
                const isSelf = m.user_id === currentUserId
                const isOwner = m.role === 'owner'
                const editable = canManageMembers && !isSelf && !isOwner
                return (
                  <div key={m.user_id} className="flex items-center justify-between gap-3 p-3.5 text-xs transition-colors hover:bg-muted/30">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-medium">
                        <span className="truncate text-foreground font-semibold">{m.email}</span>
                        {isSelf ? (
                          <Badge variant="secondary" className="text-[10px] rounded-full">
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
                        <SelectTrigger className="h-8 w-32 shrink-0 rounded-lg text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="developer">Developer</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline" className="shrink-0 capitalize rounded-full text-[11px] font-medium px-2.5">
                        {m.role}
                      </Badge>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 px-1">
              <span>{members.length} member{members.length === 1 ? '' : 's'} enrolled</span>
              {canManageMembers ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10 rounded-lg cursor-pointer"
                  onClick={() => setTab('invitations')}
                >
                  <UserPlusIcon className="size-3.5" />
                  <span>Invite new teammate</span>
                </Button>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent value="invitations" className="space-y-4 pt-3 min-h-[360px]">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Generate a secure, single-use invitation token. The invitee must register or authenticate with the designated email address to activate membership.
            </p>
            {canManageMembers ? (
              <>
                <div className="rounded-2xl border border-border/80 bg-card/60 p-4 shadow-xs">
                  <FieldGroup className="gap-4">
                    <Field>
                      <FieldLabel htmlFor="org-invite-email" className="text-xs font-medium">Recipient email</FieldLabel>
                      <Input
                        id="org-invite-email"
                        name="email"
                        type="email"
                        className="h-9 rounded-xl text-xs"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="teammate@organization.com"
                        autoComplete="email"
                        spellCheck={false}
                      />
                      <FieldDescription className="text-[11px]">Must correspond to the account used to claim the invite link.</FieldDescription>
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs font-medium">Assigned privilege tier</FieldLabel>
                      <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as OrgRole)}>
                        <SelectTrigger className="h-9 w-44 rounded-xl text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="developer">Developer</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                      <FieldDescription className="text-[11px]">{ROLE_HELP[inviteRole]}</FieldDescription>
                    </Field>
                    <Button
                      type="button"
                      size="sm"
                      className="w-fit h-9 gap-2 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-all cursor-pointer"
                      disabled={!inviteEmail.trim()}
                      onClick={() =>
                        void run(async () => {
                          const result = await invite(inviteRole, inviteEmail.trim())
                          setInviteUrl(inviteLink(result.token))
                          setInviteEmail('')
                        }, 'Invitation link ready — copy and send it')
                      }
                    >
                      <UserPlusIcon className="size-3.5" />
                      <span>Generate Invitation Link</span>
                    </Button>
                  </FieldGroup>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Single-Use Cryptographic Token</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Each link contains an authenticated token that permanently expires once claimed by the designated email.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Building2Icon className="size-3.5 text-primary" />
                      <span>Automated Role Provisioning</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Joining teammates instantly receive workspace access permissions matching their configured role tier.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-border/80 bg-muted/30 p-4 text-xs text-muted-foreground">
                Only organization owners and administrators have permissions to dispatch team invitations.
              </div>
            )}
          </TabsContent>

          <TabsContent value="audit" className="space-y-3 pt-3 min-h-[360px]">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Immutable audit ledger capturing governance actions including invitations, role revisions, and ownership handoffs.
            </p>
            <div className="max-h-72 overflow-y-auto divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/60 shadow-xs">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="p-3 text-xs space-y-0.5">
                  <div className="font-semibold text-foreground">{entry.action}</div>
                  <div className="text-[11px] text-muted-foreground tabular-nums">
                    {entry.actor_email ?? entry.actor_user_id ?? 'system'} · {entry.resource_type}
                    {entry.resource_id ? ` · ${entry.resource_id.slice(0, 8)}` : ''} ·{' '}
                    {new Date(entry.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
              {auditEntries.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">No governance events recorded.</div>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent value="danger" className="space-y-4 pt-3 min-h-[360px]">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Administrative guardrails and irrevocable tenancy actions. Requires primary workspace ownership privileges.
            </p>
            <div className="space-y-2.5 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 shadow-xs">
              <div className="text-sm font-semibold text-destructive flex items-center gap-2">
                <AlertTriangleIcon className="size-4" />
                <span>Disable or Restore Organization</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Disabling suspends all endpoint ingestion, webhooks, and team access across the entire organization until explicitly reactivated.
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
                  className="rounded-xl h-9 cursor-pointer active:scale-[0.98] transition-all"
                >
                  Suspend Organization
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
                  className="rounded-xl h-9 cursor-pointer active:scale-[0.98] transition-all"
                >
                  Reactivate Organization
                </Button>
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-border/80 bg-card/60 p-4 shadow-xs">
              <div className="text-sm font-semibold text-foreground">Transfer Primary Ownership</div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Transfers root tenancy and administrative supremacy to another member. You will automatically retain an Administrator seat.
              </p>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Designate New Owner</Label>
                <Select
                  value={transferUserId || undefined}
                  onValueChange={setTransferUserId}
                  disabled={myRole !== 'owner'}
                >
                  <SelectTrigger className="h-9 w-full rounded-xl text-xs">
                    <SelectValue placeholder="Choose eligible team member" />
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
              </div>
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
                className="h-9 rounded-xl cursor-pointer active:scale-[0.98] transition-all font-medium"
              >
                Execute Ownership Handoff
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
