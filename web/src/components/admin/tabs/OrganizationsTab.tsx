import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangleIcon,
  Building2Icon,
  CheckCircle2Icon,
  FolderTreeIcon,
  PowerOffIcon,
  SearchIcon,
} from 'lucide-react'
import { disableOrganization, restoreOrganization } from '../../../lib/api'
import { useWorkspaces } from '../../../hooks/useWorkspaces'
import type { Organization } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { CopyButton } from '@/components/ui/CopyButton'
import { WorkspaceTeamMembers } from '../../workspaces/WorkspaceTeamMembers'

type Props = {
  organizations: Organization[]
  onChanged: () => void
  onError: (message: string) => void
}

type FilterStatus = 'all' | 'active' | 'disabled'

export function OrganizationsTab({ organizations, onChanged, onError }: Props) {
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(organizations[0]?.id ?? null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all')
  const [busy, setBusy] = useState(false)
  const [confirmDisableOrg, setConfirmDisableOrg] = useState<Organization | null>(null)

  const { workspaces, isLoading: workspacesLoading } = useWorkspaces(selectedOrgId)

  // Ensure an organization is selected if available
  useEffect(() => {
    if (!selectedOrgId && organizations.length > 0) {
      setSelectedOrgId(organizations[0].id)
    } else if (selectedOrgId && !organizations.some((o) => o.id === selectedOrgId) && organizations.length > 0) {
      setSelectedOrgId(organizations[0].id)
    }
  }, [selectedOrgId, organizations])

  // Filter organizations
  const filteredOrganizations = useMemo(() => {
    return organizations.filter((org) => {
      const matchesSearch =
        org.name.toLowerCase().includes(search.toLowerCase()) ||
        org.id.toLowerCase().includes(search.toLowerCase())
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'active'
          ? org.is_active
          : !org.is_active
      return matchesSearch && matchesStatus
    })
  }, [organizations, search, statusFilter])

  const selectedOrg = useMemo(() => {
    return organizations.find((o) => o.id === selectedOrgId) ?? null
  }, [organizations, selectedOrgId])

  async function handleToggleStatus(org: Organization) {
    setBusy(true)
    try {
      if (org.is_active) {
        await disableOrganization(org.id)
      } else {
        await restoreOrganization(org.id)
      }
      onChanged()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(false)
      setConfirmDisableOrg(null)
    }
  }

  return (
    <div className="flex h-[calc(100vh-12rem)] min-h-[500px] flex-col rounded-xl border border-border bg-card overflow-hidden shadow-xs">
      {/* Top Filter and Stats Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2">
          <Building2Icon className="size-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Multi-Tenant Organizations</span>
          <Badge variant="secondary" className="font-mono text-xs">
            {organizations.length} total
          </Badge>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search by name or UUID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>
          <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-sm transition ${
                statusFilter === 'all' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All ({organizations.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`px-2.5 py-1 rounded-sm transition ${
                statusFilter === 'active' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Active ({organizations.filter((o) => o.is_active).length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('disabled')}
              className={`px-2.5 py-1 rounded-sm transition ${
                statusFilter === 'disabled' ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Disabled ({organizations.filter((o) => !o.is_active).length})
            </button>
          </div>
        </div>
      </div>

      {/* Master-Detail Split Pane */}
      <div className="flex flex-1 min-h-0 divide-x divide-border">
        {/* Left Master List */}
        <div className="w-80 sm:w-96 shrink-0 flex flex-col min-h-0 bg-muted/10">
          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {filteredOrganizations.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No organizations match filter.
              </div>
            ) : (
              filteredOrganizations.map((org) => {
                const isSelected = org.id === selectedOrgId
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => setSelectedOrgId(org.id)}
                    className={`w-full p-3.5 text-left transition flex flex-col gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-accent/80 border-l-4 border-l-primary'
                        : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-foreground truncate">
                        {org.name}
                      </span>
                      <Badge
                        variant={org.is_active ? 'secondary' : 'destructive'}
                        className="text-[10px] shrink-0"
                      >
                        {org.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                      <span>{org.id.slice(0, 14)}…</span>
                      <span className="text-[10px]">
                        {new Date(org.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right Detail Pane */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 bg-card space-y-6">
          {selectedOrg ? (
            <>
              {/* Organization Overview Card */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-foreground">{selectedOrg.name}</h2>
                      <Badge variant={selectedOrg.is_active ? 'secondary' : 'destructive'}>
                        {selectedOrg.is_active ? 'Active Organization' : 'Disabled'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>Organization UUID:</span>
                      <code className="font-mono bg-muted px-1.5 py-0.5 rounded text-[11px] text-foreground">
                        {selectedOrg.id}
                      </code>
                      <CopyButton value={selectedOrg.id} label="Copy ID" />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedOrg.is_active ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => setConfirmDisableOrg(selectedOrg)}
                        className="gap-1.5 text-xs shadow-xs"
                      >
                        <PowerOffIcon className="size-3.5" />
                        Disable Organization
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleToggleStatus(selectedOrg)}
                        className="gap-1.5 text-xs border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10"
                      >
                        <CheckCircle2Icon className="size-3.5" />
                        Restore Organization
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border/60 text-xs">
                  <div>
                    <div className="text-muted-foreground text-[10px] uppercase font-semibold">Created</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {new Date(selectedOrg.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground text-[10px] uppercase font-semibold">Status</div>
                    <div className="font-medium text-foreground mt-0.5 flex items-center gap-1">
                      {selectedOrg.is_active ? (
                        <span className="text-emerald-500 flex items-center gap-1">● Enabled</span>
                      ) : (
                        <span className="text-rose-500 flex items-center gap-1">● Suspended</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground text-[10px] uppercase font-semibold">Workspaces</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {workspaces.length} workspace{workspaces.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground text-[10px] uppercase font-semibold">Governance</div>
                    <div className="font-medium text-foreground mt-0.5">Workspace-Scoped</div>
                  </div>
                </div>
              </div>

              {/* Workspaces Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FolderTreeIcon className="size-4 text-primary" />
                    <h3 className="text-sm font-semibold text-foreground">
                      Workspaces ({workspaces.length})
                    </h3>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Workspaces partition endpoints and event storage
                  </span>
                </div>

                {workspacesLoading ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    Loading workspaces...
                  </div>
                ) : workspaces.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                    No workspaces configured for this organization.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {workspaces.map((ws) => (
                      <Card key={ws.id} className="border-border/80 shadow-2xs">
                        <CardHeader className="p-4 pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-semibold text-foreground">
                              {ws.name}
                            </CardTitle>
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {ws.retention_hours != null
                                ? `${ws.retention_hours}h Retention`
                                : 'Default Retention'}
                            </Badge>
                          </div>
                          <CardDescription className="font-mono text-[11px] truncate flex items-center gap-1 mt-1">
                            <span>ID: {ws.id}</span>
                            <CopyButton value={ws.id} />
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="p-4 pt-1 text-xs text-muted-foreground">
                          <div className="flex justify-between items-center border-t border-border/40 pt-2">
                            <span>Created {new Date(ws.created_at).toLocaleDateString()}</span>
                            <span className="text-[11px] text-foreground font-medium">Tenant Isolated</span>
                          </div>
                          <WorkspaceTeamMembers workspaceId={ws.id} />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-muted-foreground text-xs">
              Select an organization from the list on the left to inspect its workspaces and governance.
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog for Disabling Organization */}
      <AlertDialog open={Boolean(confirmDisableOrg)} onOpenChange={(open) => !open && setConfirmDisableOrg(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangleIcon className="size-5" />
              Disable Organization &quot;{confirmDisableOrg?.name}&quot;?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground space-y-2">
              <p>
                Disabling this organization will immediately suspend all associated workspaces, reject incoming webhooks for tenant endpoints, and terminate active WebSocket client bridges.
              </p>
              <p className="font-semibold text-foreground">
                This action can be restored at any time, but will cause immediate service disruption for active users of this tenant.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => confirmDisableOrg && void handleToggleStatus(confirmDisableOrg)}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {busy ? 'Disabling...' : 'Yes, Disable Organization'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
