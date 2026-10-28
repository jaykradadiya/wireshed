import { useMemo, useState } from 'react'
import {
  ActivityIcon,
  Building2Icon,
  RefreshCwIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldAlertIcon,
  SlidersIcon,
  UsersIcon,
} from 'lucide-react'
import { impersonateUser } from '../../lib/api'
import { setAuthToken } from '../../lib/auth'
import { useAdminConsole } from '../../hooks/useAdminConsole'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AuditLogTab } from './tabs/AuditLogTab'
import { ConfigTab } from './tabs/ConfigTab'
import { EndpointsTab } from './tabs/EndpointsTab'
import { MetricsTab } from './tabs/MetricsTab'
import { OrganizationsTab } from './tabs/OrganizationsTab'
import { UsersTab } from './tabs/UsersTab'

type Props = {
  open: boolean
  onClose: () => void
  onImpersonateSuccess: () => void
}

export function AdminModal({ open, onClose, onImpersonateSuccess }: Props) {
  const [tab, setTab] = useState('metrics')
  const {
    metrics,
    users,
    allEndpoints,
    totalAnalytics,
    organizations,
    retentionHours,
    setRetentionHours,
    maxDBSizeMB,
    setMaxDBSizeMB,
    maxEventsPerEndpoint,
    setMaxEventsPerEndpoint,
    loading,
    pruning,
    error,
    setError,
    saveStatus,
    pruneResult,
    loadData,
    saveConfig,
    triggerPrune,
  } = useAdminConsole(open)

  const usersByID = useMemo(() => new Map(users.map((user) => [user.id, user])), [users])

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault()
    try {
      await saveConfig()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update config')
    }
  }

  async function handleImpersonate(targetUserId: string) {
    try {
      const res = await impersonateUser(targetUserId)
      setAuthToken(res.token, true)
      onClose()
      onImpersonateSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impersonation failed')
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl lg:max-w-5xl p-6">
        <DialogHeader>
          <div className="flex items-center justify-between pr-8">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 shrink-0">
                <ShieldAlertIcon className="size-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 ring-1 ring-amber-500/20">
                    System Governance
                  </span>
                </div>
                <DialogTitle className="text-xl">
                  Super Admin Console
                </DialogTitle>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              disabled={loading}
              className="gap-2 rounded-xl cursor-pointer transition-all duration-150 active:scale-95 text-xs h-9"
            >
              <RefreshCwIcon className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh telemetry</span>
            </Button>
          </div>
          <DialogDescription className="pt-1 text-xs leading-relaxed">
            Real-time infrastructure observability, system database retention thresholds, tenant inspection, and audit trail governance.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        <Tabs value={tab} onValueChange={setTab} className="pt-2">
          <TabsList className="grid h-10 w-full grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1 sm:grid-cols-6">
            <TabsTrigger value="metrics" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <ActivityIcon className="size-3.5" /> Metrics
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <UsersIcon className="size-3.5" /> Users
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <SlidersIcon className="size-3.5" /> Retention
            </TabsTrigger>
            <TabsTrigger value="endpoints" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <ServerIcon className="size-3.5" /> Endpoints
            </TabsTrigger>
            <TabsTrigger value="organizations" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <Building2Icon className="size-3.5" /> Orgs
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-1.5 rounded-lg text-xs font-medium cursor-pointer">
              <ScrollTextIcon className="size-3.5" /> Audit
            </TabsTrigger>
          </TabsList>

          <TabsContent value="metrics" className="pt-4">
            <MetricsTab metrics={metrics} />
          </TabsContent>
          <TabsContent value="users" className="pt-4">
            <UsersTab users={users} onImpersonate={(id) => void handleImpersonate(id)} />
          </TabsContent>
          <TabsContent value="config" className="pt-4">
            <ConfigTab
              retentionHours={retentionHours}
              maxDBSizeMB={maxDBSizeMB}
              maxEventsPerEndpoint={maxEventsPerEndpoint}
              saveStatus={saveStatus}
              pruning={pruning}
              pruneResult={pruneResult}
              onRetentionChange={setRetentionHours}
              onMaxDBSizeChange={setMaxDBSizeMB}
              onMaxEventsChange={setMaxEventsPerEndpoint}
              onSave={(e) => void handleSaveConfig(e)}
              onTriggerPrune={() => void triggerPrune()}
              metrics={metrics}
            />
          </TabsContent>
          <TabsContent value="endpoints" className="pt-4">
            <EndpointsTab
              endpoints={allEndpoints}
              usersByID={usersByID}
              totalAnalytics={totalAnalytics}
              metrics={metrics}
            />
          </TabsContent>
          <TabsContent value="organizations" className="pt-4">
            <OrganizationsTab
              organizations={organizations}
              onChanged={() => void loadData()}
              onError={setError}
            />
          </TabsContent>
          <TabsContent value="audit" className="pt-4">
            <AuditLogTab organizations={organizations} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
