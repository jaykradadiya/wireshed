import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIcon,
  ArrowLeftIcon,
  Building2Icon,
  RefreshCwIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldAlertIcon,
  SlidersIcon,
  UsersIcon,
  MessageSquareIcon,
} from 'lucide-react'
import { impersonateUser } from '../../lib/api'
import { setAuthToken } from '../../lib/auth'
import { useAdminConsole } from '../../hooks/useAdminConsole'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { MetricsTab } from './tabs/MetricsTab'
import { OrganizationsTab } from './tabs/OrganizationsTab'
import { EndpointsTab } from './tabs/EndpointsTab'
import { UsersTab } from './tabs/UsersTab'
import { ConfigTab } from './tabs/ConfigTab'
import { AuditLogTab } from './tabs/AuditLogTab'
import { FeedbackTab } from './tabs/FeedbackTab'
import type { User } from '../../types'

type Props = {
  user: User | null
  onClose: () => void
  onImpersonateSuccess: () => void
  initialTab?: string
}

type TabKey = 'metrics' | 'organizations' | 'endpoints' | 'users' | 'config' | 'audit' | 'feedback'

export function AdminPage({ user, onClose, onImpersonateSuccess, initialTab = 'metrics' }: Props) {
  // Sync tab with URL hash if present (#admin/organizations, etc.)
  const [tab, setTab] = useState<TabKey>(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#admin/')) {
      const sub = window.location.hash.replace('#admin/', '') as TabKey
      if (['metrics', 'organizations', 'endpoints', 'users', 'config', 'audit', 'feedback'].includes(sub)) {
        return sub
      }
    }
    return (initialTab as TabKey) || 'metrics'
  })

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
  } = useAdminConsole(true)

  const usersByID = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])

  // Hash listener and Esc key handling
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    function handleHashChange() {
      if (window.location.hash.startsWith('#admin/')) {
        const sub = window.location.hash.replace('#admin/', '') as TabKey
        if (['metrics', 'organizations', 'endpoints', 'users', 'config', 'audit'].includes(sub)) {
          setTab(sub)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('hashchange', handleHashChange)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [onClose])

  function handleTabChange(newTab: TabKey) {
    setTab(newTab)
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#admin/${newTab}`)
    }
  }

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

  const tabLabels: Record<TabKey, string> = {
    metrics: 'System Health & Metrics',
    organizations: 'Multi-Tenant Organizations',
    endpoints: 'Global Endpoint Fleet',
    users: 'Registered User Accounts',
    config: 'Retention & Storage Rules',
    audit: 'Forensic Audit Log',
    feedback: 'Feedback & Bug Reports',
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground">
      {/* Top Admin Header Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <ShieldAlertIcon className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground">Super Admin & Fleet Governance</span>
              <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400 text-[10px]">
                Platform Level
              </Badge>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Console</span>
              <span>/</span>
              <span className="font-medium text-foreground">{tabLabels[tab]}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Live System Indicator */}
          <div className="hidden md:flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-600 dark:text-emerald-400">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span className="font-medium">Go 1.22 Runtime Online</span>
          </div>

          {/* Refresh Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
            className="gap-1.5 text-xs h-8"
          >
            <RefreshCwIcon className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          {/* Back to Console Button */}
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onClose}
            className="gap-1.5 text-xs h-8"
          >
            <ArrowLeftIcon className="size-3.5" />
            <span>Exit Admin</span>
            <kbd className="hidden sm:inline-block ml-1 rounded bg-primary-foreground/20 px-1 text-[10px] text-primary-foreground">
              Esc
            </kbd>
          </Button>
        </div>
      </header>

      {/* Main Body: Sidebar + Content */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Admin Navigation Sidebar */}
        <aside className="w-64 shrink-0 flex flex-col justify-between border-r border-border bg-card/60 p-4">
          <div className="space-y-1">
            <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Administration
            </div>

            <button
              type="button"
              onClick={() => handleTabChange('metrics')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'metrics'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ActivityIcon className="size-4 shrink-0" />
                <span>Observability</span>
              </div>
              {metrics ? (
                <span
                  className={`text-[10px] rounded-full px-1.5 py-0.2 ${
                    tab === 'metrics' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {metrics.num_goroutines} gr
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('organizations')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'organizations'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Building2Icon className="size-4 shrink-0" />
                <span>Organizations</span>
              </div>
              <span
                className={`text-[10px] rounded-full px-1.5 py-0.2 ${
                  tab === 'organizations' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                }`}
              >
                {organizations.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('endpoints')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'endpoints'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ServerIcon className="size-4 shrink-0" />
                <span>Endpoint Fleet</span>
              </div>
              <span
                className={`text-[10px] rounded-full px-1.5 py-0.2 ${
                  tab === 'endpoints' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                }`}
              >
                {allEndpoints.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('users')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'users'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <UsersIcon className="size-4 shrink-0" />
                <span>User Accounts</span>
              </div>
              <span
                className={`text-[10px] rounded-full px-1.5 py-0.2 ${
                  tab === 'users' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                }`}
              >
                {users.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('config')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'config'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <SlidersIcon className="size-4 shrink-0" />
                <span>Retention & Storage</span>
              </div>
              {metrics ? (
                <span
                  className={`text-[10px] rounded-full px-1.5 py-0.2 font-mono ${
                    tab === 'config' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {metrics.database_size_pretty}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('audit')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'audit'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ScrollTextIcon className="size-4 shrink-0" />
                <span>Forensic Audit</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('feedback')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer ${
                tab === 'feedback'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <MessageSquareIcon className="size-4 shrink-0" />
                <span>Feedback & Bugs</span>
              </div>
            </button>
          </div>

          {/* Sidebar Footer User Info */}
          <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2">
            <div className="text-[10px] uppercase font-semibold text-muted-foreground">Super Admin Session</div>
            <div className="text-xs font-medium text-foreground truncate">
              {user?.email ?? 'super_admin'}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full text-left text-[11px] text-primary hover:underline cursor-pointer flex items-center gap-1"
            >
              <ArrowLeftIcon className="size-3" />
              <span>Return to live developer app</span>
            </button>
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 min-h-0 overflow-y-auto p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                {error}
              </div>
            ) : null}

            {tab === 'metrics' && (
              <MetricsTab
                metrics={metrics}
                maxDBSizeMB={maxDBSizeMB}
                onNavigateTab={(t) => handleTabChange(t as TabKey)}
              />
            )}

            {tab === 'organizations' && (
              <OrganizationsTab
                organizations={organizations}
                onChanged={() => void loadData()}
                onError={setError}
              />
            )}

            {tab === 'endpoints' && (
              <EndpointsTab
                endpoints={allEndpoints}
                usersByID={usersByID}
                totalAnalytics={totalAnalytics}
                metrics={metrics}
              />
            )}

            {tab === 'users' && (
              <UsersTab
                users={users}
                onImpersonate={(targetId) => void handleImpersonate(targetId)}
              />
            )}

            {tab === 'config' && (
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
            )}

            {tab === 'audit' && (
              <AuditLogTab organizations={organizations} />
            )}

            {tab === 'feedback' && (
              <FeedbackTab />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
