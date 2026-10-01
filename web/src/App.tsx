import { useCallback, useEffect, useMemo, useState } from 'react'
import { LiveEventView } from './components/events/LiveEventView'
import { EndpointControls } from './components/endpoints/EndpointControls'
import { EndpointPanel } from './components/endpoints/EndpointPanel'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { useBridge } from './hooks/useBridge'
import { useEndpoints } from './hooks/useEndpoints'
import { useEventDetail, useEvents } from './hooks/useEvents'
import { buildEventViews } from './lib/eventViews'
import {
  clearPrefs,
  loadBridgeEnabled,
  loadForwarding,
  loadToken,
  saveBridgeEnabled,
  saveForwarding,
  saveToken,
} from './lib/prefs'
import { SecretToast } from './components/ui/SecretToast'
import type { UpdatedFrame } from './types'

export default function App() {
  const {
    endpoints,
    create,
    update,
    remove,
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
  const [createdSecret, setCreatedSecret] = useState<{
    slug: string
    secret: string
    publicUrl: string
  } | null>(null)

  const active = useMemo(() => {
    if (endpoints.length === 0) return null
    if (selectedId) {
      return endpoints.find((ep) => ep.id === selectedId) ?? endpoints[0] ?? null
    }
    return endpoints[0] ?? null
  }, [endpoints, selectedId])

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
    mutate,
    isLoading: eventsLoading,
    error: eventsError,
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

  const { detail, loading: detailLoading, reload: reloadDetail } = useEventDetail(selectedEventId)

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

  function clearAction() {
    setActionMessage(null)
    setActionError(null)
  }

  function handleSelectEndpoint(id: string) {
    const ep = endpoints.find((e) => e.id === id)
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
  }) {
    const result = await create({
      name: input.name,
      slug: input.slug,
      forward_to: input.forward_to || undefined,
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
  }) {
    if (!active) return
    await update(active.id, {
      name: input.name,
      forward_to: input.forward_to,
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
    setActionMessage(`Deleted /h/${slugToClear}`)
    setActionError(null)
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

  return (
    <DashboardLayout
      endpoints={endpoints}
      activeId={active?.id ?? null}
      onSelectEndpoint={handleSelectEndpoint}
      onEdit={() => {
        if (!active) return
        setPanel('edit')
      }}
      onNew={() => setPanel('new')}
      onDelete={() => {
        if (!active) return
        const ok = window.confirm(
          `Delete endpoint “${active.name}” (/h/${active.slug})? This cannot be undone.`,
        )
        if (!ok) return
        void handleDelete().catch((err: unknown) => {
          setActionError(err instanceof Error ? err.message : 'Delete failed')
          setActionMessage(null)
        })
      }}
      onSettings={() => setPanel('settings')}
    >
      {endpointsError ? (
        <div className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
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
      ) : (
        <div className="border-b border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-500">
          {endpointsLoading
            ? 'Loading endpoints…'
            : 'No endpoints yet — click New to create one.'}
        </div>
      )}

      {eventsError ? (
        <div className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-1.5 text-xs text-red-700">
          Events: {eventsError.message}
        </div>
      ) : null}

      <LiveEventView
        events={eventViews}
        eventsLoading={eventsLoading}
        detailLoading={detailLoading && Boolean(selectedEventId)}
        canReplay={canReplay}
        onSelectEvent={setSelectedEventId}
        selectedId={selectedEventId}
        feedKey={slug}
        onReplay={(id) => {
          void handleReplay(id)
        }}
      />

      {panel ? (
        <EndpointPanel
          mode={panel}
          endpoint={active}
          bridgeToken={bridgeToken}
          adminKey={adminKey}
          onClose={() => setPanel(null)}
          onSaveEdit={handleSaveEdit}
          onCreate={handleCreate}
          onDelete={handleDelete}
          onSaveAdminKey={saveAdminKey}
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
    </DashboardLayout>
  )
}
