import { useEffect, useMemo, useRef, useState } from 'react'
import { PlusIcon, WebhookIcon } from 'lucide-react'
import { DeleteEventDialog } from './components/events/DeleteEventDialog'
import { LiveEventView } from './components/events/LiveEventView'
import { DeleteEndpointDialog } from './components/endpoints/DeleteEndpointDialog'
import { EndpointControls } from './components/endpoints/EndpointControls'
import { EndpointPanel } from './components/endpoints/EndpointPanel'
import { AuthModal } from './components/auth/AuthModal'
import { AdminPage } from './components/admin/AdminPage'
import { OrgSettingsModal } from './components/organizations/OrgSettingsModal'
import { WorkspaceSettingsModal } from './components/workspaces/WorkspaceSettingsModal'
import { FeedbackModal } from './components/feedback/FeedbackModal'
import { InterceptorModal } from './components/interceptor/InterceptorModal'
import { DeadLetterPanel } from './components/endpoints/DeadLetterPanel'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { useBridge } from './hooks/useBridge'
import { useEndpoints } from './hooks/useEndpoints'
import { useEventDetail, useEvents } from './hooks/useEvents'
import { useOrganizations, useOrgMembers } from './hooks/useOrganizations'
import { useWorkspaces } from './hooks/useWorkspaces'
import { buildEventViews } from './lib/eventViews'
import { replayDisabledReason } from './lib/forwarding'
import { useScope } from './lib/ScopeContext'
import { apiBase } from './lib/apiBase'
import { claimEndpoints, getEndpointBySlug, getMe, acceptInvitation } from './lib/api'
import { clearAuthToken, getAuthToken, getDeviceID, getEndpointToken, saveEndpointToken } from './lib/auth'
import { parseInviteHash } from './lib/invite'
import {
  clearPrefs,
  loadForwarding,
  loadToken,
  saveForwarding,
  saveToken,
} from './lib/prefs'
import { Button } from './components/ui/button'
import { SecretToast } from './components/ui/SecretToast'
import { Skeleton } from './components/ui/skeleton'
import type { Endpoint, UpdatedFrame, User } from './types'

type PanelMode = 'edit' | 'new' | 'settings' | null

export default function App() {
  const { organizationId, setOrganizationId, workspaceId, setWorkspaceId } = useScope()
  const {
    endpoints,
    create,
    update,
    remove,
    mutate: mutateEndpoints,
    isLoading: endpointsLoading,
    error: endpointsError,
  } = useEndpoints(workspaceId ? { workspaceId } : undefined)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<PanelMode>(null)
  const [bridgeToken, setBridgeToken] = useState('')
  const [forwarding, setForwarding] = useState(false)
  const [replayingId, setReplayingId] = useState<string | null>(null)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [bridgeEpoch, setBridgeEpoch] = useState(0)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [removeEventId, setRemoveEventId] = useState<string | null>(null)
  const [removeEventBusy, setRemoveEventBusy] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [interceptorOpen, setInterceptorOpen] = useState(false)
  const [pendingInvite, setPendingInvite] = useState<string | null>(null)
  const inviteAttemptRef = useRef<string | null>(null)
  const [adminOpen, setAdminOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash.startsWith('#admin'),
  )
  const [orgSettingsOpen, setOrgSettingsOpen] = useState(false)
  const [workspaceSettingsOpen, setWorkspaceSettingsOpen] = useState(false)
  const [claimNudgeCount, setClaimNudgeCount] = useState<number | null>(null)
  const [claimBusy, setClaimBusy] = useState(false)
  const [sharedEndpoints, setSharedEndpoints] = useState<Endpoint[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('wireshed_shared_endpoints') || '[]') as Endpoint[]
    } catch {
      return []
    }
  })
  const [createdSecret, setCreatedSecret] = useState<{
    slug: string
    secret: string
    publicUrl: string
  } | null>(null)

  const { organizations, mutate: mutateOrganizations } = useOrganizations()
  const orgIdForSettings = organizationId || organizations[0]?.id || null
  const { members } = useOrgMembers(orgIdForSettings)
  const { workspaces } = useWorkspaces(orgIdForSettings)
  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === workspaceId) ?? null,
    [workspaces, workspaceId],
  )

  function addSharedEndpoint(ep: Endpoint) {
    let normalizedEp = ep
    if (!normalizedEp.public_url) {
      const knownBase = endpoints.find((e) => e.public_url)?.public_url
      if (knownBase && normalizedEp.slug) {
        const idx = knownBase.lastIndexOf('/h/')
        if (idx !== -1) {
          normalizedEp = { ...normalizedEp, public_url: `${knownBase.slice(0, idx)}/h/${normalizedEp.slug}` }
        }
      }
    }
    setSharedEndpoints((prev) => {
      const filtered = prev.filter((item) => item.id !== normalizedEp.id && item.slug !== normalizedEp.slug)
      const updated = [normalizedEp, ...filtered]
      localStorage.setItem('wireshed_shared_endpoints', JSON.stringify(updated))
      return updated
    })
    setSelectedId(normalizedEp.id)
  }

  function removeSharedEndpoint(id: string) {
    setSharedEndpoints((prev) => {
      const updated = prev.filter((item) => item.id !== id)
      localStorage.setItem('wireshed_shared_endpoints', JSON.stringify(updated))
      return updated
    })
    if (selectedId === id) {
      setSelectedId(endpoints[0]?.id ?? null)
    }
  }

  async function handleQuickOpenSlug(rawSlug: string): Promise<boolean> {
    let clean = rawSlug.trim()
    const tokenMatch = clean.match(/token=([a-zA-Z0-9_-]+)/)
    const slugMatch =
      clean.match(/#\/e\/([a-zA-Z0-9_-]+)/) ||
      clean.match(/\/h\/([a-zA-Z0-9_-]+)/) ||
      clean.match(/\/e\/([a-zA-Z0-9_-]+)/)
    if (slugMatch) clean = slugMatch[1]

    if (tokenMatch) {
      saveEndpointToken(clean, tokenMatch[1])
      saveToken(clean, tokenMatch[1])
    }

    try {
      const res = await getEndpointBySlug(clean)
      const epWithUrl: Endpoint = {
        ...res.endpoint,
        public_url: res.public_url || res.endpoint.public_url,
      }
      addSharedEndpoint(epWithUrl)
      return true
    } catch {
      return false
    }
  }

  useEffect(() => {
    const token = getAuthToken()
    if (!token) return
    getMe()
      .then((res) => {
        if (res.user) setUser(res.user)
      })
      .catch(() => {
        clearAuthToken()
        setUser(null)
      })
  }, [])

  useEffect(() => {
    if (!user) {
      setClaimNudgeCount(null)
      return
    }
    const deviceId = getDeviceID()
    const claimable = endpoints.filter(
      (ep) => !ep.user_id && ep.device_id && ep.device_id === deviceId,
    ).length
    setClaimNudgeCount(claimable > 0 ? claimable : null)
  }, [user, endpoints])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const hash = window.location.hash
    const invite = parseInviteHash(hash)
    if (invite) {
      setPendingInvite(invite)
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      return
    }
    const tokenMatch = hash.match(/token=([a-zA-Z0-9_-]+)/)
    const slugMatch =
      hash.match(/#\/e\/([a-zA-Z0-9_-]+)/) ||
      window.location.pathname.match(/\/e\/([a-zA-Z0-9_-]+)/)
    if (slugMatch) {
      const shareSlug = slugMatch[1]
      if (tokenMatch) {
        const shareToken = tokenMatch[1]
        saveEndpointToken(shareSlug, shareToken)
        saveToken(shareSlug, shareToken)
        setBridgeToken(shareToken)
      }
      getEndpointBySlug(shareSlug)
        .then((res) => {
          const epWithUrl: Endpoint = {
            ...res.endpoint,
            public_url: res.public_url || res.endpoint.public_url,
          }
          addSharedEndpoint(epWithUrl)
        })
        .catch(() => {})
    }

    function handleHashChange() {
      if (typeof window !== 'undefined') {
        if (window.location.hash.startsWith('#admin')) {
          setAdminOpen(true)
        } else {
          setAdminOpen(false)
        }
      }
    }

    window.addEventListener('hashchange', handleHashChange)
    handleHashChange()
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (!pendingInvite) return
    if (!user) {
      setAuthOpen(true)
      return
    }
    const attemptKey = `${user.id}:${pendingInvite}`
    if (inviteAttemptRef.current === attemptKey) return
    inviteAttemptRef.current = attemptKey
    let cancelled = false
    void (async () => {
      try {
        const res = await acceptInvitation(pendingInvite)
        if (cancelled) return
        setOrganizationId(res.organization_id)
        setPendingInvite(null)
        setAuthOpen(false)
        setActionMessage('Joined organization.')
        setActionError(null)
        await mutateOrganizations()
      } catch (err) {
        if (cancelled) return
        setActionError(err instanceof Error ? err.message : 'Failed to accept invitation')
        setAuthOpen(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [pendingInvite, user, setOrganizationId, mutateOrganizations])

  const allAvailableEndpoints = useMemo(() => {
    const map = new Map<string, Endpoint>()
    for (const ep of endpoints) {
      map.set(ep.id, ep)
    }
    for (const ep of sharedEndpoints) {
      if (!map.has(ep.id)) {
        map.set(ep.id, ep)
      }
    }
    return Array.from(map.values())
  }, [endpoints, sharedEndpoints])

  const active = useMemo(() => {
    if (allAvailableEndpoints.length === 0) return null
    if (selectedId) {
      return allAvailableEndpoints.find((ep) => ep.id === selectedId) ?? allAvailableEndpoints[0] ?? null
    }
    return allAvailableEndpoints[0] ?? null
  }, [allAvailableEndpoints, selectedId])

  const slug = active?.slug ?? null

  useEffect(() => {
    if (!active) {
      setBridgeToken('')
      return
    }
    setSelectedId((current) => current ?? active.id)
    const stored = loadToken(active.slug)
    const fromApi = active.secret_key || ''
    const token = fromApi || stored
    if (fromApi && stored !== fromApi) {
      saveToken(active.slug, fromApi)
    }
    setBridgeToken(token)
    setForwarding(loadForwarding(active.slug))
  }, [active?.id, active?.slug, active?.secret_key])

  const selectedEventIdRef = useRef(selectedEventId)
  selectedEventIdRef.current = selectedEventId
  const reloadDetailRef = useRef<(() => Promise<void>) | null>(null)
  const onUpdatedRef = useRef<((frame: UpdatedFrame) => void) | null>(null)

  const { connected } = useBridge({
    slug,
    token: bridgeToken || null,
    enabled: Boolean(slug && bridgeToken),
    forwarding,
    epoch: bridgeEpoch,
    onUpdated: (frame) => onUpdatedRef.current?.(frame),
    onDispatch: () => {
      clearAction()
    },
  })

  const {
    events,
    applyUpdate,
    test,
    replay,
    remove: removeEvent,
    mutate,
    isLoading: eventsLoading,
    error: eventsError,
    hasMore,
    loadingMore,
    loadMore,
  } = useEvents(slug, connected)

  useEffect(() => {
    onUpdatedRef.current = (frame: UpdatedFrame) => {
      applyUpdate({
        event_id: frame.event_id,
        forwarding_status: frame.forwarding_status,
        attempt_count: frame.attempt_count,
        forwarded_at: frame.forwarded_at,
        last_error: frame.last_error,
      })
      if (frame.event_id === selectedEventIdRef.current) {
        void reloadDetailRef.current?.()
      }
    }
  }, [applyUpdate])

  useEffect(() => {
    if (!connected || !slug) return
    void mutate()
  }, [connected, slug, mutate])

  const { detail, loading: detailLoading, error: detailError, reload: reloadDetail } =
    useEventDetail(selectedEventId, slug, connected)

  useEffect(() => {
    reloadDetailRef.current = reloadDetail
  }, [reloadDetail])

  useEffect(() => {
    setSelectedEventId(null)
  }, [slug])

  useEffect(() => {
    if (events.length === 0) {
      setSelectedEventId(null)
      return
    }
    setSelectedEventId((current) => {
      if (current && events.some((ev) => ev.id === current)) return current
      return events[0]?.id ?? null
    })
  }, [events])

  const eventViews = useMemo(
    () => buildEventViews(events, slug ?? '', detail),
    [events, slug, detail],
  )

  const publicUrl = useMemo(() => {
    if (!active) return `${window.location.origin}/h/—`
    const knownBase = endpoints.find((e) => e.public_url)?.public_url
    const knownPrefix =
      knownBase && knownBase.lastIndexOf('/h/') !== -1
        ? knownBase.slice(0, knownBase.lastIndexOf('/h/'))
        : null

    if (active.public_url) {
      if (
        knownPrefix &&
        active.public_url.startsWith(window.location.origin) &&
        !knownPrefix.startsWith(window.location.origin)
      ) {
        return `${knownPrefix}/h/${active.slug}`
      }
      return active.public_url
    }

    if (knownPrefix && active.slug) {
      return `${knownPrefix}/h/${active.slug}`
    }
    return `${window.location.origin}/h/${active.slug}`
  }, [active, endpoints])

  const canReplay =
    Boolean(active?.forward_to?.trim()) && connected && forwarding

  const replayReason = replayDisabledReason({
    connected,
    forwarding,
    hasForwardTo: Boolean(active?.forward_to?.trim()),
  })

  const isMutable = useMemo(() => {
    if (!active) return false
    if (user?.role === 'super_admin') return true
    if (user?.id && active.user_id && user.id === active.user_id) return true
    if (!active.user_id && active.device_id && active.device_id === getDeviceID()) return true
    if (getEndpointToken(active.slug)) return true
    return false
  }, [active, user])

  const canManageOrg = useMemo(() => {
    if (!user || !orgIdForSettings) return false
    const me = members.find((m) => m.user_id === user.id)
    return me?.role === 'owner' || me?.role === 'admin' || user.role === 'super_admin'
  }, [user, orgIdForSettings, members])

  function clearAction() {
    setActionMessage(null)
    setActionError(null)
  }

  function handleSelectEndpoint(id: string) {
    const ep = allAvailableEndpoints.find((e) => e.id === id)
    if (!ep) return
    clearAction()
    setSelectedId(ep.id)
    setBridgeToken(loadToken(ep.slug))
    setForwarding(loadForwarding(ep.slug))
    setSelectedEventId(null)
  }

  async function handleCreate(input: {
    name: string
    slug?: string
    forward_to: string
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
  }) {
    const result = await create({
      name: input.name,
      slug: input.slug,
      forward_to: input.forward_to || undefined,
      visibility: input.visibility,
      custom_response_code: input.custom_response_code,
      custom_response_body: input.custom_response_body,
      workspace_id: workspaceId || undefined,
    })
    if (result.endpoint.secret_key) {
      saveToken(result.endpoint.slug, result.endpoint.secret_key)
      setBridgeToken(result.endpoint.secret_key)
      const url = result.public_url || `${window.location.origin}/h/${result.endpoint.slug}`
      setCreatedSecret({
        slug: result.endpoint.slug,
        secret: result.endpoint.secret_key,
        publicUrl: url,
      })
    }
    saveForwarding(result.endpoint.slug, false)
    setSelectedId(result.endpoint.id)
    setForwarding(false)
    setBridgeEpoch((n) => n + 1)
    setActionMessage(`Created /h/${result.endpoint.slug}`)
    setActionError(null)
  }

  async function handleSaveEdit(input: {
    name: string
    forward_to: string
    bridgeToken: string
    is_active: boolean
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
    is_paused?: boolean
    maintenance_reason?: string
    max_body_bytes?: number
    rate_limit_per_minute?: number
    response_mode?: 'immediate' | 'wait_for_forward'
    retention_hours?: number
    max_stored_events?: number
    retry_max_attempts?: number
    retry_window_hours?: number
    retry_initial_delay_seconds?: number
    retry_backoff_multiplier?: number
    strict_ordering?: boolean
  }) {
    if (!active) return
    const patch: Parameters<typeof update>[1] = {
      name: input.name,
      forward_to: input.forward_to,
      is_active: input.is_active,
      visibility: input.visibility,
      custom_response_code: input.custom_response_code,
      custom_response_body: input.custom_response_body,
    }
    if (input.is_paused !== undefined) patch.is_paused = input.is_paused
    if (input.maintenance_reason !== undefined) patch.maintenance_reason = input.maintenance_reason
    if (input.max_body_bytes !== undefined) patch.max_body_bytes = input.max_body_bytes
    if (input.rate_limit_per_minute !== undefined) patch.rate_limit_per_minute = input.rate_limit_per_minute
    if (input.response_mode !== undefined) patch.response_mode = input.response_mode
    if (input.retention_hours !== undefined) patch.retention_hours = input.retention_hours
    if (input.max_stored_events !== undefined) patch.max_stored_events = input.max_stored_events
    if (input.retry_max_attempts !== undefined) patch.retry_max_attempts = input.retry_max_attempts
    if (input.retry_window_hours !== undefined) patch.retry_window_hours = input.retry_window_hours
    if (input.retry_initial_delay_seconds !== undefined) {
      patch.retry_initial_delay_seconds = input.retry_initial_delay_seconds
    }
    if (input.retry_backoff_multiplier !== undefined) {
      patch.retry_backoff_multiplier = input.retry_backoff_multiplier
    }
    if (input.strict_ordering !== undefined) patch.strict_ordering = input.strict_ordering
    await update(active.id, patch)
    saveToken(active.slug, input.bridgeToken)
    setBridgeToken(input.bridgeToken)
    setBridgeEpoch((n) => n + 1)
    setActionMessage('Endpoint updated')
    setActionError(null)
  }

  async function handleDelete() {
    if (!active) return
    const slugToClear = active.slug
    await remove(active.id)
    clearPrefs(slugToClear)
    setSelectedId(null)
    setSelectedEventId(null)
    setBridgeToken('')
    setForwarding(false)
    setPanel(null)
    setActionMessage(`Deleted /h/${slugToClear}`)
    setActionError(null)
  }

  async function confirmTopBarDelete() {
    setDeleteBusy(true)
    try {
      await handleDelete()
      setDeleteOpen(false)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Delete failed')
      setActionMessage(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function handleSendTest() {
    if (!active) return
    clearAction()
    try {
      const result = await test()
      setActionMessage(`Test sent · ${result?.event_id?.slice(0, 8) ?? 'ok'}`)
      await mutate()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Send Test failed')
    }
  }

  async function handleReplay(eventId: string) {
    if (!canReplay) {
      setActionError(
        'Replay needs bridge connected, local forwarding enabled, and a forward_to URL',
      )
      setActionMessage(null)
      return
    }
    if (replayingId) return
    setReplayingId(eventId)
    clearAction()
    const existing = events.find((e) => e.id === eventId)
    applyUpdate({
      event_id: eventId,
      forwarding_status: 'FORWARDING',
      attempt_count: (existing?.attempt_count ?? 0) + 1,
      last_error: null,
    })
    setActionMessage(`Replaying ${eventId.slice(0, 8)}…`)

    try {
      await replay(eventId)
      setActionMessage(`Replay forwarded · ${eventId.slice(0, 8)}`)
      if (eventId === selectedEventId) {
        await reloadDetail()
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Replay failed')
      if (existing) {
        applyUpdate({
          event_id: eventId,
          forwarding_status: existing.forwarding_status,
          attempt_count: existing.attempt_count,
          last_error: existing.last_error,
        })
      }
    } finally {
      setReplayingId(null)
    }
  }

  async function handleRemoveEvent(eventId: string) {
    clearAction()
    try {
      await removeEvent(eventId)
      if (selectedEventId === eventId) {
        setSelectedEventId(null)
      }
      setActionMessage(`Removed ${eventId.slice(0, 8)}`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Remove failed')
    }
  }

  async function confirmRemoveEvent() {
    if (!removeEventId) return
    setRemoveEventBusy(true)
    try {
      await handleRemoveEvent(removeEventId)
      setRemoveEventId(null)
    } finally {
      setRemoveEventBusy(false)
    }
  }

  async function handleClaimNudge() {
    setClaimBusy(true)
    try {
      const res = await claimEndpoints()
      setClaimNudgeCount(null)
      setActionMessage(`Claimed ${res.claimed} endpoint(s)`)
      await mutateEndpoints()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Claim failed')
    } finally {
      setClaimBusy(false)
    }
  }

  if (adminOpen && user?.role === 'super_admin') {
    return (
      <AdminPage
        user={user}
        onClose={() => {
          setAdminOpen(false)
          if (typeof window !== 'undefined' && window.location.hash.startsWith('#admin')) {
            window.history.pushState(null, '', window.location.pathname + window.location.search)
          }
        }}
        onImpersonateSuccess={() => {
          setAdminOpen(false)
          window.location.reload()
        }}
      />
    )
  }

  return (
    <DashboardLayout
      endpoints={allAvailableEndpoints}
      activeId={active?.id ?? null}
      activeEndpoint={active}
      user={user}
      canAccessAdmin={user?.role === 'super_admin'}
      canManageOrg={canManageOrg}
      isMutable={isMutable}
      publicUrl={active ? publicUrl : null}
      onSelectEndpoint={handleSelectEndpoint}
      onEdit={() => {
        if (!active) return
        setPanel('edit')
      }}
      onNew={() => setPanel('new')}
      onDelete={() => {
        if (!active) return
        setDeleteOpen(true)
      }}
      onQuickOpenSlug={handleQuickOpenSlug}
      onRemoveShared={removeSharedEndpoint}
      onSettings={() => setPanel('settings')}
      onOpenFeedback={() => setFeedbackOpen(true)}
      onOpenInterceptor={() => setInterceptorOpen(true)}
      onOpenAuth={() => setAuthOpen(true)}
      onOpenAdmin={() => {
        setAdminOpen(true)
        if (typeof window !== 'undefined' && !window.location.hash.startsWith('#admin')) {
          window.history.pushState(null, '', '#admin')
        }
      }}
      onOpenOrgSettings={() => setOrgSettingsOpen(true)}
      onOpenWorkspaceSettings={() => setWorkspaceSettingsOpen(true)}
    >
      <div className="flex h-full min-h-0 flex-col">
        {claimNudgeCount != null && claimNudgeCount > 0 ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs">
            <span>
              Claim {claimNudgeCount} endpoint{claimNudgeCount === 1 ? '' : 's'} from this device?
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="h-7"
                disabled={claimBusy}
                onClick={() => void handleClaimNudge()}
              >
                {claimBusy ? 'Claiming…' : 'Claim'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7"
                onClick={() => setClaimNudgeCount(null)}
              >
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}
        {!apiBase() && typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname) ? (
          <div className="shrink-0 flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-300">
            <span>
              Backend API URL is not set for this preview domain. Configure your backend URL to use the dashboard.
            </span>
            <Button
              variant="outline"
              size="xs"
              className="ml-2 h-6 text-xs text-amber-900 border-amber-500/40 hover:bg-amber-500/20 dark:text-amber-200"
              onClick={() => setPanel('settings')}
            >
              Set API URL
            </Button>
          </div>
        ) : null}
        {endpointsError ? (
          <div className="shrink-0 flex items-center justify-between border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
            <span>
              Failed to load endpoints: {endpointsError.message}.
            </span>
            <Button
              variant="outline"
              size="xs"
              className="ml-2 h-6 text-xs text-destructive border-destructive/40 hover:bg-destructive/20"
              onClick={() => setPanel('settings')}
            >
              Settings
            </Button>
          </div>
        ) : null}

        {active ? (
          <>
          <EndpointControls
            publicUrl={publicUrl}
            forwardTo={active.forward_to}
            connected={connected}
            forwarding={forwarding}
            hasBridgeToken={Boolean(bridgeToken)}
            isMutable={isMutable}
            visibility={active.visibility}
            secretKey={active.secret_key}
            slug={active.slug}
            stats={active.stats}
            sendTestDisabled={endpointsLoading}
            onForwardingChange={(value) => {
              setForwarding(value)
              if (slug) saveForwarding(slug, value)
              clearAction()
            }}
            onSendTest={() => {
              void handleSendTest()
            }}
            actionMessage={actionMessage}
            actionError={actionError}
          />
          {isMutable ? <DeadLetterPanel slug={active.slug} /> : null}
          </>
        ) : endpointsLoading ? (
          <div className="p-3 sm:p-4 border-b border-border/50 bg-background/50">
            <div className="rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs">
              <div className="flex flex-col gap-2 rounded-[calc(1rem-2px)] border border-border/40 bg-card p-4">
                <Skeleton className="h-3 w-20 rounded-full" />
                <Skeleton className="h-5 w-2/3 max-w-md rounded-md" />
                <Skeleton className="h-3 w-1/2 max-w-sm rounded-md" />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6 bg-background/30 backdrop-blur-xs">
            <div className="max-w-md w-full rounded-2xl border border-border/70 bg-card/60 p-1.5 shadow-xs">
              <div className="flex flex-col items-center text-center rounded-[calc(1rem-2px)] border border-border/40 bg-card p-8 space-y-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
                <div className="relative flex size-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 shadow-[0_0_30px_rgba(16,185,129,0.18)] ring-1 ring-emerald-500/20 dark:text-emerald-400">
                  <WebhookIcon className="size-7" aria-hidden="true" />
                  <span className="absolute -top-0.5 -right-0.5 flex size-3" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex size-3 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  </span>
                </div>
                <div className="space-y-1.5">
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">
                    Standby Matrix
                  </span>
                  <h3 className="text-lg font-bold tracking-tight text-foreground">
                    No Endpoints Deployed
                  </h3>
                  <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                    Deploy a local webhook relay endpoint to stream real-time payload frames and test localhost listeners.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => setPanel('new')}
                  className="group relative h-9 gap-2.5 rounded-full pl-4 pr-2 text-xs font-medium cursor-pointer shadow-sm transition-[color,background-color,border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] bg-emerald-600 hover:bg-emerald-500 text-white focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <span>Deploy First Endpoint</span>
                  <div className="flex size-5.5 items-center justify-center rounded-full bg-white/20 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:rotate-90">
                    <PlusIcon className="size-3 text-white" aria-hidden="true" />
                  </div>
                </Button>
              </div>
            </div>
          </div>
        )}

        {eventsError ? (
          <div className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-xs text-destructive">
            Events: {eventsError.message}
          </div>
        ) : null}

        {active || endpointsLoading ? (
          <LiveEventView
            events={eventViews}
            eventsLoading={eventsLoading}
            detailLoading={detailLoading && Boolean(selectedEventId)}
            detailError={detailError}
            canReplay={canReplay}
            replayReason={replayReason}
            replayingId={replayingId}
            onSelectEvent={setSelectedEventId}
            selectedId={selectedEventId}
            feedKey={slug}
            onReplay={(id) => {
              void handleReplay(id)
            }}
            onRemove={(id) => {
              setRemoveEventId(id)
            }}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onLoadMore={() => {
              void loadMore()
            }}
          />
        ) : null}
      </div>

      {panel ? (
        <EndpointPanel
          mode={panel}
          endpoint={active}
          endpoints={allAvailableEndpoints}
          user={user}
          bridgeToken={bridgeToken}
          loading={endpointsLoading && panel === 'edit'}
          onClose={() => setPanel(null)}
          onSaveEdit={handleSaveEdit}
          onCreate={handleCreate}
        />
      ) : null}

      {active ? (
        <DeleteEndpointDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          endpointName={active.name}
          endpointSlug={active.slug}
          busy={deleteBusy}
          onConfirm={() => {
            void confirmTopBarDelete()
          }}
        />
      ) : null}

      {removeEventId ? (
        <DeleteEventDialog
          open={Boolean(removeEventId)}
          onOpenChange={(open) => {
            if (!open) setRemoveEventId(null)
          }}
          eventId={removeEventId}
          busy={removeEventBusy}
          onConfirm={() => {
            void confirmRemoveEvent()
          }}
        />
      ) : null}

      {createdSecret ? (
        <SecretToast
          slug={createdSecret.slug}
          secret={createdSecret.secret}
          publicUrl={createdSecret.publicUrl}
          onDismiss={() => setCreatedSecret(null)}
        />
      ) : null}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        pendingInvite={Boolean(pendingInvite)}
        onAuthChange={(updated: User | null) => {
          setUser(updated)
          void mutateEndpoints()
        }}
      />



      {orgIdForSettings ? (
        <OrgSettingsModal
          open={orgSettingsOpen}
          orgId={orgIdForSettings}
          currentUserId={user?.id ?? null}
          onClose={() => setOrgSettingsOpen(false)}
        />
      ) : null}

      {workspaceId && orgIdForSettings && activeWorkspace ? (
        <WorkspaceSettingsModal
          open={workspaceSettingsOpen}
          workspaceId={workspaceId}
          workspaceName={activeWorkspace.name}
          organizationId={orgIdForSettings}
          currentUserId={user?.id ?? null}
          onClose={() => setWorkspaceSettingsOpen(false)}
          onOpenOrgSettings={() => {
            setWorkspaceSettingsOpen(false)
            setOrgSettingsOpen(true)
          }}
          onWorkspaceDeleted={() => {
            setWorkspaceSettingsOpen(false)
            const fallback = workspaces.find((w) => w.id !== workspaceId)
            if (fallback) {
              setWorkspaceId(fallback.id)
            } else {
              setWorkspaceId(null)
            }
          }}
        />
      ) : null}

      <FeedbackModal
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        user={user}
        activeEndpointSlug={active?.slug ?? null}
      />

      <InterceptorModal
        open={interceptorOpen}
        onOpenChange={setInterceptorOpen}
      />
    </DashboardLayout>
  )
}
