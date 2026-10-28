import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangleIcon,
  Building2Icon,
  CheckIcon,
  ChevronDownIcon,
  LayersIcon,
  PlusIcon,
  SettingsIcon,
} from 'lucide-react'
import { useOrganizations } from '../../hooks/useOrganizations'
import { useWorkspaces } from '../../hooks/useWorkspaces'
import { useScope } from '../../lib/ScopeContext'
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type Props = {
  canManageOrg?: boolean
  onOpenOrgSettings?: () => void
  onOpenWorkspaceSettings?: () => void
}

export function ScopeSwitcher({ canManageOrg = false, onOpenOrgSettings, onOpenWorkspaceSettings }: Props) {
  const { organizationId, setOrganizationId, workspaceId, setWorkspaceId, clear } = useScope()
  const { organizations } = useOrganizations()
  const { workspaces, create: createWorkspace } = useWorkspaces(organizationId)
  const [open, setOpen] = useState(false)

  // Create workspace dialog state
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false)
  const [newWorkspaceName, setNewWorkspaceName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false)

  useEffect(() => {
    if (!organizationId && organizations.length > 0) {
      setOrganizationId(organizations[0].id)
    }
  }, [organizationId, organizations, setOrganizationId])

  useEffect(() => {
    if (organizationId && workspaces.length > 0 && !workspaceId) {
      setWorkspaceId(workspaces[0].id)
    }
  }, [organizationId, workspaces, workspaceId, setWorkspaceId])

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === organizationId) ?? null,
    [organizations, organizationId],
  )

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === workspaceId) ?? null,
    [workspaces, workspaceId],
  )

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault()
    if (!newWorkspaceName.trim()) {
      setCreateError('Workspace name cannot be empty')
      return
    }
    setIsCreatingWorkspace(true)
    setCreateError(null)
    try {
      const created = await createWorkspace(newWorkspaceName.trim())
      setWorkspaceId(created.id)
      setNewWorkspaceName('')
      setCreateWorkspaceOpen(false)
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create workspace')
    } finally {
      setIsCreatingWorkspace(false)
    }
  }

  if (organizations.length === 0) return null

  const label = activeOrg
    ? `${activeOrg.name}${activeWorkspace ? ` / ${activeWorkspace.name}` : ''}`
    : 'Organization'

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="xs"
            title={label}
            className="h-7.5 min-w-0 max-w-36 sm:max-w-44 cursor-pointer justify-between gap-1.5 rounded-full px-2.5 text-xs font-normal transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.99] focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div className="flex min-w-0 items-center gap-1.5 truncate text-left">
              <Building2Icon className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate font-medium text-foreground">{label}</span>
            </div>
            <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground opacity-70" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-72 p-2">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Organization
            </DropdownMenuLabel>
            {organizations.map((org) => (
              <DropdownMenuItem
                key={org.id}
                onClick={() => {
                  setOrganizationId(org.id)
                  setOpen(false)
                }}
                className="flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {organizationId === org.id ? (
                    <CheckIcon className="size-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <div className="size-3.5" />
                  )}
                  <span className="truncate">{org.name}</span>
                </div>
                {!org.is_active ? (
                  <Badge variant="destructive" className="h-4 px-1 text-[9px]">
                    Disabled
                  </Badge>
                ) : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>

          {organizationId && workspaces.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <div className="flex items-center justify-between px-2 py-1.5">
                  <DropdownMenuLabel className="p-0 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Workspace
                  </DropdownMenuLabel>
                  {canManageOrg ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setOpen(false)
                        setCreateWorkspaceOpen(true)
                      }}
                      className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      <PlusIcon className="size-3" />
                      <span>New</span>
                    </button>
                  ) : null}
                </div>
                {workspaces.map((ws) => (
                  <DropdownMenuItem
                    key={ws.id}
                    onClick={() => {
                      setWorkspaceId(ws.id)
                      setOpen(false)
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {workspaceId === ws.id ? (
                        <CheckIcon className="size-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <div className="size-3.5" />
                      )}
                      <span className="truncate">{ws.name}</span>
                    </div>
                  </DropdownMenuItem>
                ))}

                {canManageOrg ? (
                  <DropdownMenuItem
                    onClick={() => {
                      setOpen(false)
                      setCreateWorkspaceOpen(true)
                    }}
                    className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs text-primary font-medium hover:text-primary hover:bg-primary/5"
                  >
                    <PlusIcon className="size-3.5" />
                    <span>Create workspace…</span>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuGroup>
            </>
          ) : null}

          {organizationId ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  clear()
                  setOpen(false)
                }}
                className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground"
              >
                Clear selection
              </DropdownMenuItem>
            </>
          ) : null}

          {organizationId && workspaceId && onOpenWorkspaceSettings ? (
            <>
              <DropdownMenuSeparator />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-full justify-start gap-2 px-2 text-xs cursor-pointer"
                onClick={() => {
                  setOpen(false)
                  onOpenWorkspaceSettings()
                }}
              >
                <SettingsIcon className="size-3.5" aria-hidden="true" />
                Workspace settings…
              </Button>
            </>
          ) : null}

          {canManageOrg && organizationId && onOpenOrgSettings ? (
            <>
              <DropdownMenuSeparator />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-full justify-start gap-2 px-2 text-xs cursor-pointer"
                onClick={() => {
                  setOpen(false)
                  onOpenOrgSettings()
                }}
              >
                <SettingsIcon className="size-3.5" aria-hidden="true" />
                Organization settings…
              </Button>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={createWorkspaceOpen}
        onOpenChange={(v) => {
          if (!v) {
            setCreateWorkspaceOpen(false)
            setCreateError(null)
            setNewWorkspaceName('')
          }
        }}
      >
        <DialogContent className="sm:max-w-md p-6">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20 shrink-0">
                <LayersIcon className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary ring-1 ring-primary/20">
                    Environment Namespace
                  </span>
                </div>
                <DialogTitle className="text-xl">Create Workspace</DialogTitle>
              </div>
            </div>
            <DialogDescription className="pt-1 text-xs leading-relaxed">
              Workspaces isolate webhook endpoints, ingress logs, and scoped API tokens within <span className="font-semibold text-foreground">{activeOrg?.name}</span>.
            </DialogDescription>
          </DialogHeader>

          {createError ? (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangleIcon className="size-4 shrink-0" />
              <span>{createError}</span>
            </div>
          ) : null}

          <form onSubmit={handleCreateWorkspace} className="space-y-4 pt-1">
            <FieldGroup className="gap-3.5">
              <Field>
                <FieldLabel className="text-xs font-medium">Workspace Name</FieldLabel>
                <Input
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                  placeholder="e.g. Staging, Production, Ingress-EU"
                  className="h-9 rounded-xl text-xs"
                />
                <FieldDescription className="text-[11px]">
                  Use distinct environments like Staging, Production, or QA.
                </FieldDescription>
              </Field>
            </FieldGroup>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-xl text-xs cursor-pointer"
                onClick={() => setCreateWorkspaceOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isCreatingWorkspace || !newWorkspaceName.trim()}
                className="h-9 rounded-xl text-xs font-medium shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                {isCreatingWorkspace ? 'Creating…' : 'Create Workspace'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
