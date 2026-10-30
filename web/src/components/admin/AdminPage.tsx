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

type TabConfig = {
  key: TabKey
  label: string
  shortLabel: string
  icon: typeof ActivityIcon
  description: string
}

const TABS: readonly TabConfig[] = [
  {
    key: 'metrics',
    label: 'Observability & Vitals',
    shortLabel: 'Observability',
    icon: ActivityIcon,
    description: 'Real-time telemetry, host CPU/RAM saturation, and Go runtime goroutines',
  },
  {
    key: 'organizations',
    label: 'Multi-Tenant Organizations',
    shortLabel: 'Organizations',
    icon: Building2Icon,
    description: 'Enterprise workspace boundaries, member seat limits, and RBAC policies',
  },
  {
    key: 'endpoints',
    label: 'Global Endpoint Fleet',
    shortLabel: 'Fleet',
    icon: ServerIcon,
    description: 'Inventory, public/private topology, and real-time ingestion targets',
  },
  {
    key: 'users',
    label: 'User Accounts & Access',
    shortLabel: 'Users',
    icon: UsersIcon,
    description: 'Registered developer credentials, impersonation, and authorization roles',
  },
  {
    key: 'config',
    label: 'Retention & Pruning Rules',
    shortLabel: 'Storage',
    icon: SlidersIcon,
    description: 'Postgres cap eviction threshold, TTL windows, and manual prune routines',
  },
  {
    key: 'audit',
    label: 'Forensic Audit Log',
    shortLabel: 'Audit',
    icon: ScrollTextIcon,
    description: 'Immutable record of organization modifications and administrative activities',
  },
  {
    key: 'feedback',
    label: 'Feedback & Bug Reports',
    shortLabel: 'Feedback',
    icon: MessageSquareIcon,
    description: 'Developer issue triage, resolution status, and incoming user bug reports',
  },
]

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
        if (['metrics', 'organizations', 'endpoints', 'users', 'config', 'audit', 'feedback'].includes(sub)) {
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

  const currentTabConfig = useMemo(() => {
    return TABS.find((t) => t.key === tab) ?? TABS[0]
  }, [tab])

  const tabCounts = useMemo<Record<TabKey, string | number | null>>(() => {
    return {
      metrics: metrics ? `${metrics.num_goroutines} gr` : null,
      organizations: organizations.length,
      endpoints: allEndpoints.length,
      users: users.length,
      config: metrics?.database_size_pretty ?? null,
      audit: null,
      feedback: null,
    }
  }, [metrics, organizations.length, allEndpoints.length, users.length])

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground selection:bg-amber-500/20">
      {/* Ambient Ethereal Glow Mesh (Vibe: Ethereal Glass) */}
      <div
        className="pointer-events-none fixed -top-48 left-1/2 -translate-x-1/2 h-[480px] w-[960px] rounded-full bg-gradient-to-b from-amber-500/10 via-emerald-500/5 to-transparent blur-[120px]"
        aria-hidden="true"
      />

      {/* Floating Command Header */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border/50 bg-background/80 px-4 backdrop-blur-2xl sm:px-6 lg:px-8">
        <div className="flex items-center gap-3.5">
          {/* Double-bezel shield mark */}
          <div className="flex size-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 shadow-[0_0_24px_rgba(245,158,11,0.14)] ring-1 ring-amber-500/20 dark:text-amber-400">
            <ShieldAlertIcon className="size-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                Fleet Governance
              </span>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400">
                Super Admin
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Console</span>
              <span className="opacity-40">/</span>
              <span className="font-medium text-foreground">{currentTabConfig.shortLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Live System Indicator */}
          <div className="hidden md:inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 font-mono text-xs font-medium text-emerald-700 shadow-xs dark:text-emerald-400">
            <span className="relative flex size-2 shrink-0 items-center justify-center" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            </span>
            <span>Go 1.22 Online</span>
          </div>

          {/* Refresh Action */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
            className="h-8.5 gap-1.5 rounded-full px-3 text-xs cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
          >
            <RefreshCwIcon className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>

          {/* Nested CTA & Button-in-Button Exit Action */}
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onClose}
            className="group relative h-8.5 gap-2 rounded-full pl-3.5 pr-2 text-xs font-medium cursor-pointer shadow-sm transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span>Exit Admin</span>
            <div className="flex size-5 items-center justify-center rounded-full bg-primary-foreground/20 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:-translate-x-0.5">
              <ArrowLeftIcon className="size-3 text-primary-foreground" aria-hidden="true" />
            </div>
            <kbd className="hidden sm:inline-block rounded-xs bg-primary-foreground/20 px-1 py-0.2 font-mono text-[9px] text-primary-foreground/90">
              Esc
            </kbd>
          </Button>
        </div>
      </header>

      {/* Mobile Segmented Horizontal Nav (Below 768px) */}
      <div className="md:hidden flex items-center gap-1.5 overflow-x-auto border-b border-border/50 bg-card/40 px-3 py-2 backdrop-blur-md">
        {TABS.map((t) => {
          const Icon = t.icon
          const isActive = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => handleTabChange(t.key)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                isActive
                  ? 'bg-foreground text-background shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{t.shortLabel}</span>
            </button>
          )
        })}
      </div>

      {/* Main Split: Machined Sidebar + Stage */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Admin Sidebar */}
        <aside className="hidden md:flex w-64 lg:w-72 shrink-0 flex-col justify-between border-r border-border/50 bg-card/30 p-4 backdrop-blur-xl lg:p-5">
          <div className="space-y-1.5">
            <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/80">
              Governance Modules
            </div>

            {TABS.map((t) => {
              const Icon = t.icon
              const isActive = tab === t.key
              const countBadge = tabCounts[t.key]
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleTabChange(t.key)}
                  className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                    isActive
                      ? 'bg-foreground text-background shadow-[0_4px_16px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.18)] dark:shadow-[0_4px_20px_rgba(255,255,255,0.06),inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-muted-foreground hover:bg-accent/40 hover:text-foreground'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                        isActive ? 'scale-105' : 'group-hover:scale-105'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t.shortLabel}</span>
                  </div>
                  {countBadge !== null ? (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] tabular-nums transition-colors ${
                        isActive
                          ? 'bg-background/20 text-background'
                          : 'bg-muted/80 text-muted-foreground'
                      }`}
                    >
                      {countBadge}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {/* Double-Bezel Super Admin Session Card */}
          <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs">
            <div className="rounded-[calc(1rem-2px)] border border-border/40 bg-muted/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Session Active
                </span>
                <span className="flex size-2 items-center justify-center" aria-hidden="true">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                </span>
              </div>
              <div className="truncate font-mono text-xs font-medium text-foreground">
                {user?.email ?? 'super_admin'}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="group flex w-full cursor-pointer items-center gap-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeftIcon className="size-3 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" />
                <span>Return to developer app</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Content Area / Stage */}
        <main className="flex-1 min-h-0 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
          <div className="mx-auto max-w-6xl space-y-8 animate-in fade-in-40 duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]">
            {/* Masthead Banner */}
            <div className="flex flex-col gap-2.5 border-b border-border/50 pb-6">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-primary">
                  Governance Deck
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  Live Sync Active
                </span>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
                    {currentTabConfig.label}
                  </h1>
                  <p className="mt-1 text-xs text-muted-foreground lg:text-sm">
                    {currentTabConfig.description}
                  </p>
                </div>
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive shadow-xs">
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
