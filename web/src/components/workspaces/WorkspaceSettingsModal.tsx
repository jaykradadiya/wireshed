import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangleIcon,
  Building2Icon,
  CheckCircle2Icon,
  ClockIcon,
  KeyRoundIcon,
  LayersIcon,
  PlusIcon,
  SettingsIcon,
  ShieldAlertIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react'
import { useOrgMembers } from '../../hooks/useOrganizations'
import { useWorkspaceMembers } from '../../hooks/useWorkspaceMembers'
import { useWorkspaceTokens } from '../../hooks/useWorkspaceTokens'
import { useWorkspaces } from '../../hooks/useWorkspaces'
import type { WorkspaceRole, WorkspaceTokenScope } from '../../types'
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
  workspaceId: string
  workspaceName: string
  organizationId: string
  currentUserId: string | null
  onClose: () => void
  onOpenOrgSettings?: () => void
  onWorkspaceDeleted?: () => void
}

const ROLE_HELP: Record<WorkspaceRole, string> = {
  admin: 'Manage workspace members, tokens, and endpoints.',
  developer: 'Create and manage endpoints in this workspace.',
  viewer: 'Read-only access to workspace endpoints and events.',
}

const AVAILABLE_SCOPES: { id: WorkspaceTokenScope; label: string; desc: string }[] = [
  { id: 'endpoints:read', label: 'endpoints:read', desc: 'List endpoints and inspect configuration' },
  { id: 'endpoints:write', label: 'endpoints:write', desc: 'Create, update, and delete endpoints' },
  { id: 'events:read', label: 'events:read', desc: 'Inspect payloads and request headers' },
  { id: 'events:write', label: 'events:write', desc: 'Ingest events into webhook endpoints' },
]

export function WorkspaceSettingsModal({
  open,
  workspaceId,
  workspaceName,
  organizationId,
  currentUserId,
  onClose,
  onOpenOrgSettings,
  onWorkspaceDeleted,
}: Props) {
  const { members, setRole, add, remove } = useWorkspaceMembers(workspaceId)
  const { members: orgMembers } = useOrgMembers(organizationId)
  const { workspaces, update: updateWorkspace, remove: removeWorkspace } = useWorkspaces(organizationId)
  const { tokens, createToken, revokeToken } = useWorkspaceTokens(workspaceId)

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w.id === workspaceId) ?? null,
    [workspaces, workspaceId],
  )

  const isDefaultWorkspace = useMemo(
    () => (currentWorkspace?.name ?? workspaceName).toLowerCase() === 'default',
    [currentWorkspace, workspaceName],
  )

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

  const [tab, setTab] = useState('general')

  // General tab state
  const [name, setName] = useState(workspaceName)
  const [retentionHours, setRetentionHours] = useState<string>('')
  const [isSavingGeneral, setIsSavingGeneral] = useState(false)

  // Members tab state
  const [addUserId, setAddUserId] = useState('')
  const [addRole, setAddRole] = useState<WorkspaceRole>('developer')

  // Tokens tab state
  const [tokenName, setTokenName] = useState('')
  const [selectedScopes, setSelectedScopes] = useState<WorkspaceTokenScope[]>([
    'endpoints:read',
    'endpoints:write',
    'events:read',
    'events:write',
  ])
  const [createdSecret, setCreatedSecret] = useState<string | null>(null)
  const [isCreatingToken, setIsCreatingToken] = useState(false)

  // Danger tab state
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  // Status & error banners
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      const activeName = currentWorkspace?.name ?? workspaceName
      setName(activeName)
      setRetentionHours(
        currentWorkspace?.retention_hours != null ? String(currentWorkspace.retention_hours) : '',
      )
      setError(null)
      setStatus(null)
      setCreatedSecret(null)
      setDeleteConfirm('')
    }
  }, [open, currentWorkspace, workspaceName])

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

  async function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Workspace name cannot be empty')
      return
    }
    setIsSavingGeneral(true)
    setError(null)
    setStatus(null)
    try {
      const parsedHours = retentionHours.trim() ? parseInt(retentionHours.trim(), 10) : null
      if (parsedHours !== null && (isNaN(parsedHours) || parsedHours < 1)) {
        throw new Error('Retention hours must be a positive number')
      }
      await updateWorkspace(workspaceId, {
        name: name.trim(),
        retention_hours: parsedHours ?? undefined,
        clear_retention: parsedHours === null,
      })
      setStatus('Workspace settings saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update workspace')
    } finally {
      setIsSavingGeneral(false)
    }
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault()
    if (!tokenName.trim()) {
      setError('Token name is required')
      return
    }
    if (selectedScopes.length === 0) {
      setError('Select at least one permission scope')
      return
    }
    setIsCreatingToken(true)
    setError(null)
    setStatus(null)
    try {
      const result = await createToken({
        name: tokenName.trim(),
        scopes: selectedScopes,
      })
      setCreatedSecret(result.secret)
      setTokenName('')
      setStatus(`API Token "${result.token.name}" created`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API token')
    } finally {
      setIsCreatingToken(false)
    }
  }

  function toggleScope(scope: WorkspaceTokenScope) {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    )
  }

  async function handleDeleteWorkspace() {
    if (deleteConfirm.trim() !== (currentWorkspace?.name ?? workspaceName)) {
      setError('Please type the exact workspace name to confirm deletion')
      return
    }
    setIsDeleting(true)
    setError(null)
    try {
      await removeWorkspace(workspaceId)
      onWorkspaceDeleted?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete workspace')
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20 shrink-0">
              <LayersIcon className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary ring-1 ring-primary/20">
                  Workspace Environment
                </span>
                {isDefaultWorkspace ? (
                  <Badge variant="outline" className="border-primary/30 bg-primary/5 text-primary text-[10px] font-medium">
                    Default Workspace
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                    Active
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-xl">Workspace Settings</DialogTitle>
            </div>
          </div>
          <DialogDescription className="pt-1 text-xs leading-relaxed">
            Active workspace: <span className="font-semibold text-foreground">{currentWorkspace?.name ?? workspaceName}</span>. Configure environment properties, manage teammate permissions, and provision scoped API tokens.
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

        <Tabs value={tab} onValueChange={setTab} className="pt-1">
          <TabsList className="grid h-10 w-full grid-cols-4 gap-1 rounded-xl bg-muted/60 p-1">
            <TabsTrigger value="general" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <SettingsIcon className="size-3.5" /> General
            </TabsTrigger>
            <TabsTrigger value="members" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <UsersIcon className="size-3.5" /> Members
            </TabsTrigger>
            <TabsTrigger value="tokens" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <KeyRoundIcon className="size-3.5" /> API Tokens
            </TabsTrigger>
            <TabsTrigger value="danger" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer text-destructive data-[state=active]:text-destructive">
              <ShieldAlertIcon className="size-3.5" /> Danger
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: GENERAL */}
          <TabsContent value="general" className="space-y-4 pt-3 min-h-[380px] flex flex-col justify-between">
            <form onSubmit={handleSaveGeneral} className="space-y-4">
              <div className="rounded-2xl border border-border/80 bg-card/60 p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground">Workspace Identifier</h4>
                    <p className="text-[11px] text-muted-foreground">Unique UUID used in API headers and CLI commands.</p>
                  </div>
                  <div className="flex items-center gap-2 bg-muted/40 px-2.5 py-1 rounded-lg border border-border/60">
                    <code className="font-mono text-[11px] text-foreground select-all">{workspaceId}</code>
                    <CopyButton value={workspaceId} size="icon-xs" />
                  </div>
                </div>

                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="ws-name" className="text-xs font-medium">Workspace Name</FieldLabel>
                    <Input
                      id="ws-name"
                      name="workspace-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Production, Staging, QA"
                      autoComplete="off"
                      disabled={!canManageMembers}
                      className="h-9 rounded-xl text-xs"
                    />
                    <FieldDescription className="text-[11px]">
                      Display name for this environment across your team.
                    </FieldDescription>
                  </Field>

                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel className="text-xs font-medium">Event Retention</FieldLabel>
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <ClockIcon className="size-3" />
                        {retentionHours ? `${retentionHours} hours` : 'Unlimited (Default)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[
                        { label: '24 Hours (1 Day)', value: '24' },
                        { label: '72 Hours (3 Days)', value: '72' },
                        { label: '168 Hours (7 Days)', value: '168' },
                        { label: '720 Hours (30 Days)', value: '720' },
                        { label: 'Unlimited', value: '' },
                      ].map((preset) => (
                        <Button
                          key={preset.label}
                          type="button"
                          variant={retentionHours === preset.value ? 'default' : 'outline'}
                          size="xs"
                          disabled={!canManageMembers}
                          onClick={() => setRetentionHours(preset.value)}
                          className="rounded-lg text-[11px] cursor-pointer"
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                    <div className="pt-2">
                      <Input
                        id="ws-retention-hours"
                        name="retention-hours"
                        type="number"
                        inputMode="numeric"
                        aria-label="Custom retention hours"
                        min="1"
                        value={retentionHours}
                        onChange={(e) => setRetentionHours(e.target.value)}
                        placeholder="Custom hours (leave empty for unlimited)"
                        disabled={!canManageMembers}
                        className="h-8 rounded-xl text-xs w-64"
                      />
                    </div>
                    <FieldDescription className="text-[11px]">
                      Payloads and webhook delivery traces older than this threshold will be pruned automatically.
                    </FieldDescription>
                  </Field>
                </FieldGroup>
              </div>

              {canManageMembers ? (
                <div className="flex items-center justify-end pt-1">
                  <Button
                    type="submit"
                    disabled={isSavingGeneral}
                    className="h-9 rounded-xl text-xs font-medium shadow-xs active:scale-95 transition-all cursor-pointer"
                  >
                    {isSavingGeneral ? 'Saving…' : 'Save Changes'}
                  </Button>
                </div>
              ) : null}
            </form>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border/50 px-1">
              <span>Organization: <span className="font-medium text-foreground">{organizationId}</span></span>
              <span>Scope: <span className="font-medium text-foreground">Workspace Tenant</span></span>
            </div>
          </TabsContent>

          {/* TAB 2: MEMBERS */}
          <TabsContent value="members" className="space-y-4 pt-3 min-h-[380px] flex flex-col justify-between">
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground leading-relaxed">
                {canManageMembers
                  ? 'Configure individual access policies for teammates in this workspace:'
                  : 'Workspace roster view. Administrative alterations require workspace admin or organization ownership credentials.'}
              </p>

              <div className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/60 overflow-hidden shadow-xs">
                {members.map((m) => {
                  const orgMember = orgMembers.find((o) => o.user_id === m.user_id)
                  const isSelf = m.user_id === currentUserId
                  const isProtected = orgMember?.role === 'owner' || orgMember?.role === 'admin'
                  const editable = canManageMembers && !isSelf && !isProtected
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
                          {isProtected ? (
                            <Badge variant="outline" className="text-[10px] rounded-full border-primary/30 bg-primary/5 text-primary">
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
                              <SelectTrigger className="h-8 w-32 rounded-lg text-xs">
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
                              variant="ghost"
                              size="sm"
                              className="h-8 text-[11px] rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer active:scale-95 transition-all"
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
                          <Badge variant="outline" className="capitalize rounded-full text-[11px] font-medium px-2.5">
                            {m.role}
                          </Badge>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* EMPTY STATE: When all org members are already in this workspace */}
              {canManageMembers && addableMembers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-6 text-center flex flex-col items-center justify-center gap-3 shadow-xs">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
                    <UsersIcon className="size-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-semibold text-foreground">All organization members enrolled</h4>
                    <p className="text-[11px] text-muted-foreground max-w-sm mx-auto leading-relaxed">
                      Every member of your organization already has access to this workspace. Teammates must first be invited to your organization before they can be assigned here.
                    </p>
                  </div>
                  {onOpenOrgSettings ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-2 rounded-xl text-xs font-medium cursor-pointer active:scale-95 transition-all shadow-xs"
                      onClick={() => {
                        onClose()
                        onOpenOrgSettings()
                      }}
                    >
                      <Building2Icon className="size-3.5" />
                      <span>Invite Teammates in Organization Settings</span>
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {/* ADD MEMBER FORM: When there are org members not yet in this workspace */}
              {canManageMembers && addableMembers.length > 0 ? (
                <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 space-y-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <UserPlusIcon className="size-4 text-primary" />
                    <span>Add Workspace Member</span>
                  </div>
                  <FieldGroup className="gap-3.5">
                    <Field>
                      <FieldLabel className="text-xs font-medium">Organization Teammate</FieldLabel>
                      <Select value={addUserId} onValueChange={setAddUserId}>
                        <SelectTrigger className="h-9 rounded-xl text-xs">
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
                      <FieldDescription className="text-[11px]">Only accounts enrolled in this organization may join the workspace.</FieldDescription>
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs font-medium">Workspace Role</FieldLabel>
                      <Select value={addRole} onValueChange={(v) => setAddRole(v as WorkspaceRole)}>
                        <SelectTrigger className="h-9 w-44 rounded-xl text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="developer">Developer</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                      <FieldDescription className="text-[11px]">{ROLE_HELP[addRole]}</FieldDescription>
                    </Field>
                    <Button
                      type="button"
                      size="sm"
                      className="w-fit h-9 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-all cursor-pointer"
                      disabled={!addUserId}
                      onClick={() =>
                        void run(async () => {
                          await add(addUserId, addRole)
                          setAddUserId('')
                        }, 'Member added to workspace')
                      }
                    >
                      Add to Workspace
                    </Button>
                  </FieldGroup>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border/50 px-1">
              <span>{members.length} member{members.length === 1 ? '' : 's'} assigned to this workspace</span>
              {canManageMembers && onOpenOrgSettings ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10 rounded-lg cursor-pointer"
                  onClick={() => {
                    onClose()
                    onOpenOrgSettings()
                  }}
                >
                  <UserPlusIcon className="size-3.5" />
                  <span>Invite to Organization</span>
                </Button>
              ) : null}
            </div>
          </TabsContent>

          {/* TAB 3: API TOKENS */}
          <TabsContent value="tokens" className="space-y-4 pt-3 min-h-[380px] flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Provision headless API tokens for CI/CD pipelines, automated testing, and CLI integrations scoped strictly to this workspace.
              </p>

              {createdSecret ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
                      <span>API Token Generated Successfully</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setCreatedSecret(null)}
                      className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Dismiss
                    </Button>
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Copy your API secret token now. For security purposes, this token will not be displayed again.
                  </p>
                  <div className="flex items-center gap-2 bg-background/90 p-2 rounded-xl border border-border/80">
                    <code className="font-mono text-xs text-foreground min-w-0 flex-1 truncate select-all">
                      {createdSecret}
                    </code>
                    <CopyButton value={createdSecret} size="sm" label="Copy Secret" />
                  </div>
                </div>
              ) : null}

              {/* ACTIVE TOKENS LIST */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-foreground">Active Workspace Tokens</h4>
                {tokens.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border/80 bg-muted/10 p-5 text-center text-xs text-muted-foreground">
                    No API tokens provisioned for this workspace yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/60 overflow-hidden shadow-xs">
                    {tokens.map((tok) => (
                      <div key={tok.id} className="flex items-center justify-between gap-3 p-3.5 text-xs transition-colors hover:bg-muted/30">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 font-medium">
                            <span className="font-semibold text-foreground">{tok.name}</span>
                            {tok.revoked_at ? (
                              <Badge variant="destructive" className="text-[10px] rounded-full">
                                Revoked
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                Active
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {tok.scopes.map((sc) => (
                              <span
                                key={sc}
                                className="font-mono text-[10px] bg-muted/60 text-muted-foreground px-1.5 py-0.5 rounded border border-border/50"
                              >
                                {sc}
                              </span>
                            ))}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            Created {new Date(tok.created_at).toLocaleDateString()}
                            {tok.last_used_at ? ` · Last used ${new Date(tok.last_used_at).toLocaleDateString()}` : ' · Never used'}
                          </div>
                        </div>
                        {canManageMembers && !tok.revoked_at ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 text-[11px] rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer active:scale-95 transition-all"
                            onClick={() =>
                              void run(async () => {
                                await revokeToken(tok.id)
                              }, 'API token revoked')
                            }
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CREATE TOKEN FORM */}
              {canManageMembers ? (
                <form onSubmit={handleCreateToken} className="rounded-2xl border border-border/80 bg-muted/20 p-4 space-y-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <KeyRoundIcon className="size-4 text-primary" />
                    <span>Create Workspace API Token</span>
                  </div>

                  <FieldGroup className="gap-3.5">
                    <Field>
                      <FieldLabel htmlFor="ws-token-name" className="text-xs font-medium">Token Name / Description</FieldLabel>
                      <Input
                        id="ws-token-name"
                        name="token-name"
                        value={tokenName}
                        onChange={(e) => setTokenName(e.target.value)}
                        placeholder="e.g. github-ci-sync, cli-local-bridge"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-9 rounded-xl text-xs"
                      />
                    </Field>

                    <Field>
                      <FieldLabel className="text-xs font-medium">Permission Scopes</FieldLabel>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {AVAILABLE_SCOPES.map((sc) => {
                          const active = selectedScopes.includes(sc.id)
                          return (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => toggleScope(sc.id)}
                              className={`flex flex-col text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                                active
                                  ? 'border-primary/50 bg-primary/10 text-primary'
                                  : 'border-border/70 bg-card hover:bg-muted/40 text-muted-foreground'
                              }`}
                            >
                              <span className="font-mono font-semibold text-[11px] text-foreground">{sc.label}</span>
                              <span className="text-[10px] text-muted-foreground mt-0.5">{sc.desc}</span>
                            </button>
                          )
                        })}
                      </div>
                    </Field>

                    <Button
                      type="submit"
                      disabled={isCreatingToken || !tokenName.trim()}
                      className="w-fit h-9 rounded-xl text-xs font-medium shadow-xs active:scale-95 transition-all cursor-pointer"
                    >
                      <PlusIcon className="size-3.5 mr-1" />
                      {isCreatingToken ? 'Generating…' : 'Generate Token'}
                    </Button>
                  </FieldGroup>
                </form>
              ) : null}
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border/50 px-1">
              <span>{tokens.length} API token{tokens.length === 1 ? '' : 's'} registered</span>
              <span>Scope: Workspace restricted</span>
            </div>
          </TabsContent>

          {/* TAB 4: DANGER ZONE */}
          <TabsContent value="danger" className="space-y-4 pt-3 min-h-[380px] flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Irreversible administrative actions affecting this workspace and its scoped resources.
              </p>

              {isDefaultWorkspace ? (
                <div className="rounded-2xl border border-border/80 bg-muted/20 p-5 space-y-2 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <ShieldAlertIcon className="size-4 text-muted-foreground" />
                    <span>Default Workspace Protected</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    The <span className="font-semibold text-foreground">Default</span> workspace serves as the root ingress environment for this organization. It cannot be deleted.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 space-y-4 shadow-xs">
                  <div className="space-y-1">
                    <h4 className="text-xs font-semibold text-destructive flex items-center gap-1.5">
                      <Trash2Icon className="size-4" />
                      <span>Delete Workspace</span>
                    </h4>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Permanently delete <span className="font-semibold text-foreground">{currentWorkspace?.name ?? workspaceName}</span> and all associated scoped API tokens. Note: The workspace must contain zero endpoints to be deleted.
                    </p>
                  </div>

                  {canManageMembers ? (
                    <div className="space-y-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] text-muted-foreground block font-medium">
                          Type <span className="font-mono font-semibold text-foreground">{currentWorkspace?.name ?? workspaceName}</span> to confirm:
                        </label>
                        <Input
                          value={deleteConfirm}
                          onChange={(e) => setDeleteConfirm(e.target.value)}
                          placeholder={currentWorkspace?.name ?? workspaceName}
                          className="h-8 rounded-xl text-xs max-w-xs"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={
                          isDeleting ||
                          deleteConfirm.trim() !== (currentWorkspace?.name ?? workspaceName)
                        }
                        onClick={handleDeleteWorkspace}
                        className="h-8 text-xs font-medium rounded-xl cursor-pointer active:scale-95 transition-all shadow-xs"
                      >
                        {isDeleting ? 'Deleting…' : 'Delete Workspace Permanently'}
                      </Button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Only organization owners and admins can delete workspaces.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border/50 px-1">
              <span>Status: <span className="font-medium text-foreground">{isDefaultWorkspace ? 'Protected Root' : 'Standard Workspace'}</span></span>
              <span>Permissions: <span className="font-medium text-foreground">{canManageMembers ? 'Administrative' : 'Read Only'}</span></span>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
