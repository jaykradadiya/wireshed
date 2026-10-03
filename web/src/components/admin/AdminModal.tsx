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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ShieldAlertIcon className="size-5 text-amber-500" />
              Super Admin Console & Governance
            </DialogTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCwIcon className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
          <DialogDescription>
            System observability, database threshold governance, and tenant impersonation.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-md bg-destructive/15 p-2.5 text-xs text-destructive">{error}</div>
        ) : null}

        <Tabs value={tab} onValueChange={setTab} className="pt-2">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-6">
            <TabsTrigger value="metrics" className="gap-1 text-xs">
              <ActivityIcon className="size-3.5" /> Metrics
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-1 text-xs">
              <UsersIcon className="size-3.5" /> Users
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-1 text-xs">
              <SlidersIcon className="size-3.5" /> Retention
            </TabsTrigger>
            <TabsTrigger value="endpoints" className="gap-1 text-xs">
              <ServerIcon className="size-3.5" /> Endpoints
            </TabsTrigger>
            <TabsTrigger value="organizations" className="gap-1 text-xs">
              <Building2Icon className="size-3.5" /> Orgs
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-1 text-xs">
              <ScrollTextIcon className="size-3.5" /> Audit
            </TabsTrigger>
          </TabsList>

          <TabsContent value="metrics">
            <MetricsTab metrics={metrics} />
          </TabsContent>
          <TabsContent value="users">
            <UsersTab users={users} onImpersonate={(id) => void handleImpersonate(id)} />
          </TabsContent>
          <TabsContent value="config">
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
          <TabsContent value="endpoints">
            <EndpointsTab
              endpoints={allEndpoints}
              usersByID={usersByID}
              totalAnalytics={totalAnalytics}
              metrics={metrics}
            />
          </TabsContent>
          <TabsContent value="organizations">
            <OrganizationsTab
              organizations={organizations}
              onChanged={() => void loadData()}
              onError={setError}
            />
          </TabsContent>
          <TabsContent value="audit">
            <AuditLogTab organizations={organizations} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
