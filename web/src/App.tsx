import { useCallback, useEffect, useMemo, useState } from 'react'
import { WebhookIcon } from 'lucide-react'
import { DeleteEventDialog } from './components/events/DeleteEventDialog'
import { LiveEventView } from './components/events/LiveEventView'
import { DeleteEndpointDialog } from './components/endpoints/DeleteEndpointDialog'
import { EndpointControls } from './components/endpoints/EndpointControls'
import { EndpointPanel } from './components/endpoints/EndpointPanel'
import { AuthModal } from './components/auth/AuthModal'
import { AdminModal } from './components/admin/AdminModal'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { useBridge } from './hooks/useBridge'
import { useEndpoints } from './hooks/useEndpoints'
import { useEventDetail, useEvents } from './hooks/useEvents'
import { buildEventViews } from './lib/eventViews'
import { replayDisabledReason } from './lib/forwarding'
import { getEndpointBySlug, getMe } from './lib/api'
import { clearAuthToken, getAuthToken, getDeviceID, getEndpointToken, saveEndpointToken } from './lib/auth'
import {
  clearPrefs,
  loadBridgeEnabled,
  loadForwarding,
  loadToken,
  saveBridgeEnabled,
  saveForwarding,
  saveToken,
} from './lib/prefs'
import { Button } from './components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './components/ui/empty'
import { SecretToast } from './components/ui/SecretToast'
import { Skeleton } from './components/ui/skeleton'
import type { Endpoint, UpdatedFrame, User } from './types'

type PanelMode = 'edit' | 'new' | 'settings' | null

export default function App() {
  const {
    endpoints,
    create,
    update,
    remove,
    mutate: mutateEndpoints,
    isLoading: endpointsLoading,
    error: endpointsError,
    adminKey,
    saveAdminKey,
  } = useEndpoints()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<PanelMode>(null)
  const [bridgeToken, setBridgeToken] = useState('')
  const [bridgeEnabled, setBridgeEnabled] = useState(true)
  const [forwarding, setForwarding] = useState(false)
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
  const [adminOpen, setAdminOpen] = useState(false)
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

  function addSharedEndpoint(ep: Endpoint) {
    setSharedEndpoints((prev) => {
      const filtered = prev.filter((item) => item.id !== ep.id && item.slug !== ep.slug)
      const updated = [ep, ...filtered]
      localStorage.setItem('wireshed_shared_endpoints', JSON.stringify(updated))
      return updated
    })
    setSelectedId(ep.id)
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
      addSharedEndpoint(res.endpoint)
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
    if (typeof window === 'undefined') return
    const hash = window.location.hash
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
          addSharedEndpoint(res.endpoint)
        })
        .catch(() => {})
    }
  }, [])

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
    const token = stored || fromApi
    if (!stored && fromApi) {
      saveToken(active.slug, fromApi)
    }
    setBridgeToken(token)
    setBridgeEnabled(loadBridgeEnabled(active.slug))
    setForwarding(loadForwarding(active.slug))
  }, [active?.id, active?.slug, active?.secret_key])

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
  } = useEvents(slug)

  const stableOnUpdated = useCallback(
    (frame: UpdatedFrame) => {
      applyUpdate({
        event_id: frame.event_id,
        forwarding_status: frame.forwarding_status,
        attempt_count: frame.attempt_count,
        forwarded_at: frame.forwarded_at,
        last_error: frame.last_error,
      })
      void mutate()
    },
    [applyUpdate, mutate],
  )

  const { connected } = useBridge({
    slug,
    token: bridgeToken || null,
    enabled: bridgeEnabled && Boolean(slug && bridgeToken),
    forwarding,
    epoch: bridgeEpoch,
    onUpdated: stableOnUpdated,
    onDispatch: () => {
      void mutate()
    },
  })

  useEffect(() => {
    if (!connected || !slug) return
    void mutate()
  }, [connected, slug, mutate])

  const { detail, loading: detailLoading, error: detailError, reload: reloadDetail } =
    useEventDetail(selectedEventId)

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
    return active.public_url || `${window.location.origin}/h/${active.slug}`
  }, [active])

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
    setBridgeEnabled(loadBridgeEnabled(ep.slug))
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
    saveBridgeEnabled(result.endpoint.slug, true)
    saveForwarding(result.endpoint.slug, false)
    setSelectedId(result.endpoint.id)
    setBridgeEnabled(true)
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
  }) {
    if (!active) return
    await update(active.id, {
      name: input.name,
      forward_to: input.forward_to,
      is_active: input.is_active,
      visibility: input.visibility,
      custom_response_code: input.custom_response_code,
      custom_response_body: input.custom_response_body,
    })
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
    setBridgeEnabled(true)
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
    clearAction()
    try {
      await replay(eventId)
      setActionMessage(`Replay queued · ${eventId.slice(0, 8)}`)
      await mutate()
      if (eventId === selectedEventId) {
        await reloadDetail()
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Replay failed')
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

  return (
    <DashboardLayout
      endpoints={allAvailableEndpoints}
      activeId={active?.id ?? null}
      activeEndpoint={active}
      user={user}
      canAccessAdmin={user?.role === 'super_admin'}
      isMutable={isMutable}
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
      onOpenAuth={() => setAuthOpen(true)}
      onOpenAdmin={() => setAdminOpen(true)}
    >
      <div className="flex h-full min-h-0 flex-col">
        {endpointsError ? (
          <div className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
            Failed to load endpoints: {endpointsError.message}. Check Settings (admin key) and that
            the API is running on :8080.
          </div>
        ) : null}

        {active ? (
          <EndpointControls
            publicUrl={publicUrl}
            forwardTo={active.forward_to}
            connected={connected}
            bridgeEnabled={bridgeEnabled}
            forwarding={forwarding}
            hasBridgeToken={Boolean(bridgeToken)}
            isMutable={isMutable}
            visibility={active.visibility}
            secretKey={active.secret_key}
            slug={active.slug}
            sendTestDisabled={endpointsLoading}
            onBridgeEnabledChange={(value) => {
              setBridgeEnabled(value)
              if (slug) saveBridgeEnabled(slug, value)
              clearAction()
            }}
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
        ) : endpointsLoading ? (
          <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-card px-4 py-3">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-2/3 max-w-md" />
            <Skeleton className="h-3 w-1/2 max-w-sm" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center border-b border-border bg-card p-6">
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <WebhookIcon />
                </EmptyMedia>
                <EmptyTitle>No endpoints yet</EmptyTitle>
                <EmptyDescription>
                  Create a webhook endpoint to start ingesting events and forwarding to localhost.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button type="button" onClick={() => setPanel('new')}>
                  New endpoint
                </Button>
              </EmptyContent>
            </Empty>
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
          adminKey={adminKey}
          loading={endpointsLoading && panel === 'edit'}
          onClose={() => setPanel(null)}
          onSaveEdit={handleSaveEdit}
          onCreate={handleCreate}
          onSaveAdminKey={saveAdminKey}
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
        onAuthChange={(updated: User | null) => {
          setUser(updated)
          void mutateEndpoints()
        }}
      />

      {user?.role === 'super_admin' ? (
        <AdminModal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          onImpersonateSuccess={() => {
            window.location.reload()
          }}
        />
      ) : null}
    </DashboardLayout>
  )
}
