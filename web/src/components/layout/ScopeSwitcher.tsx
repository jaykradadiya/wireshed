import { useEffect, useMemo, useState } from 'react'
import {
  Building2Icon,
  CheckIcon,
  ChevronDownIcon,
  SettingsIcon,
} from 'lucide-react'
import { useOrganizations } from '../../hooks/useOrganizations'
import { useWorkspaces } from '../../hooks/useWorkspaces'
import { useScope } from '../../lib/ScopeContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type Props = {
  canManageOrg?: boolean
  onOpenOrgSettings?: () => void
  onOpenWorkspaceSettings?: () => void
}

export function ScopeSwitcher({ canManageOrg = false, onOpenOrgSettings, onOpenWorkspaceSettings }: Props) {
  const { organizationId, setOrganizationId, workspaceId, setWorkspaceId, clear } = useScope()
  const { organizations } = useOrganizations()
  const { workspaces } = useWorkspaces(organizationId)
  const [open, setOpen] = useState(false)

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

  if (organizations.length === 0) return null

  const label = activeOrg
    ? `${activeOrg.name}${activeWorkspace ? ` / ${activeWorkspace.name}` : ''}`
    : 'Organization'

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-8 min-w-0 max-w-[220px] items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-xs transition-colors hover:bg-accent/50 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <div className="flex min-w-0 items-center gap-1.5 truncate">
            <Building2Icon className="size-3 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium text-foreground">{label}</span>
          </div>
          <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground opacity-70" />
        </button>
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
                  <CheckIcon className="size-3.5 text-emerald-600 shrink-0" />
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
              <DropdownMenuLabel className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace
              </DropdownMenuLabel>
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
                      <CheckIcon className="size-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <div className="size-3.5" />
                    )}
                    <span className="truncate">{ws.name}</span>
                  </div>
                </DropdownMenuItem>
              ))}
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
              className="h-8 w-full justify-start gap-2 px-2 text-xs"
              onClick={() => {
                setOpen(false)
                onOpenWorkspaceSettings()
              }}
            >
              <SettingsIcon className="size-3.5" />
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
              className="h-8 w-full justify-start gap-2 px-2 text-xs"
              onClick={() => {
                setOpen(false)
                onOpenOrgSettings()
              }}
            >
              <SettingsIcon className="size-3.5" />
              Organization settings…
            </Button>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
