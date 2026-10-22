import { useEffect, useId, useRef, useState } from 'react'
import { DownloadIcon, PuzzleIcon, RefreshCwIcon } from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { generateUniqueEndpointName } from '../../lib/memorableNames'
import { formatBackoffPreview } from '../../lib/endpointControls'
import { getDeviceID } from '../../lib/auth'
import { getCustomApiBase, setCustomApiBase } from '../../lib/apiBase'
import { IPRulesEditor } from './IPRulesEditor'
import { CopyButton } from '../ui/CopyButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useInterceptor } from '../../hooks/useInterceptor'
import { InterceptorModal } from '../interceptor/InterceptorModal'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Mode = 'edit' | 'new' | 'settings'

const FORWARD_PRESET_NONE = 'none'
const FORWARD_PRESET_3000 = 'http://127.0.0.1:3000/webhooks'
const FORWARD_PRESET_8080 = 'http://127.0.0.1:8080/webhooks'
const FORWARD_PRESET_CUSTOM = 'custom'

const DEFAULT_RETRY_MAX = 5
const DEFAULT_RETRY_WINDOW = 24
const DEFAULT_RETRY_INITIAL = 30
const DEFAULT_RETRY_MULTIPLIER = 2

type SaveEditInput = {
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
}

type Props = {
  mode: Mode
  endpoint: Endpoint | null
  endpoints?: readonly Endpoint[]
  user?: User | null
  bridgeToken: string
  adminKey: string
  loading?: boolean
  onClose: () => void
  onSaveEdit: (input: SaveEditInput) => Promise<void>
  onCreate: (input: {
    name: string
    slug?: string
    forward_to: string
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
  }) => Promise<void>
  onSaveAdminKey: (key: string) => void
}

function forwardPresetValue(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return FORWARD_PRESET_NONE
  if (trimmed === FORWARD_PRESET_3000) return FORWARD_PRESET_3000
  if (trimmed === FORWARD_PRESET_8080) return FORWARD_PRESET_8080
  return FORWARD_PRESET_CUSTOM
}

function existingNameKeys(endpoints: readonly Endpoint[]): string[] {
  return endpoints.flatMap((ep) => [ep.name, ep.slug])
}

export function EndpointPanel({
  mode,
  endpoint,
  endpoints = [],
  user = null,
  bridgeToken,
  adminKey,
  loading = false,
  onClose,
  onSaveEdit,
  onCreate,
  onSaveAdminKey,
}: Props) {
  const formId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [forwardTo, setForwardTo] = useState('')
  const [token, setToken] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [isPaused, setIsPaused] = useState(false)
  const [maintenanceReason, setMaintenanceReason] = useState('')
  const [rateLimit, setRateLimit] = useState('')
  const [maxBodyBytes, setMaxBodyBytes] = useState('')
  const [maxStoredEvents, setMaxStoredEvents] = useState('')
  const [responseMode, setResponseMode] = useState<'immediate' | 'wait_for_forward'>('immediate')
  const [retryMax, setRetryMax] = useState(String(DEFAULT_RETRY_MAX))
  const [retryWindow, setRetryWindow] = useState(String(DEFAULT_RETRY_WINDOW))
  const [retryInitial, setRetryInitial] = useState(String(DEFAULT_RETRY_INITIAL))
  const [retryMultiplier, setRetryMultiplier] = useState(String(DEFAULT_RETRY_MULTIPLIER))
  const [strictOrdering, setStrictOrdering] = useState(false)
  const [keyDraft, setKeyDraft] = useState(adminKey)
  const [apiBaseDraft, setApiBaseDraft] = useState(getCustomApiBase())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editTab, setEditTab] = useState('general')
  const { available: interceptorActive } = useInterceptor()
  const [interceptorModalOpen, setInterceptorModalOpen] = useState(false)

  function applyMemorableName() {
    setName(generateUniqueEndpointName(existingNameKeys(endpoints)))
  }

  useEffect(() => {
    setError(null)
    setBusy(false)
    setKeyDraft(adminKey)
    setApiBaseDraft(getCustomApiBase())
    setEditTab('general')
    if (mode === 'edit' && endpoint) {
      setName(endpoint.name)
      setSlug(endpoint.slug)
      setForwardTo(endpoint.forward_to)
      setToken(bridgeToken)
      setIsActive(endpoint.is_active)
      setVisibility(endpoint.visibility || 'public')
      setIsPaused(Boolean(endpoint.is_paused))
      setMaintenanceReason(endpoint.maintenance_reason || '')
      setRateLimit(endpoint.rate_limit_per_minute != null ? String(endpoint.rate_limit_per_minute) : '')
      setMaxBodyBytes(endpoint.max_body_bytes != null ? String(endpoint.max_body_bytes) : '')
      setMaxStoredEvents(endpoint.max_stored_events != null ? String(endpoint.max_stored_events) : '')
      setResponseMode(endpoint.response_mode || 'immediate')
      setRetryMax(String(endpoint.retry_max_attempts ?? DEFAULT_RETRY_MAX))
      setRetryWindow(String(endpoint.retry_window_hours ?? DEFAULT_RETRY_WINDOW))
      setRetryInitial(String(endpoint.retry_initial_delay_seconds ?? DEFAULT_RETRY_INITIAL))
      setRetryMultiplier(String(endpoint.retry_backoff_multiplier ?? DEFAULT_RETRY_MULTIPLIER))
      setStrictOrdering(Boolean(endpoint.strict_ordering))
      return
    }
    if (mode === 'new') {
      setName(generateUniqueEndpointName(existingNameKeys(endpoints)))
      setSlug('')
      setForwardTo('')
      setToken('')
      setIsActive(true)
      setVisibility('public')
      setIsPaused(false)
      setMaintenanceReason('')
      setRateLimit('')
      setMaxBodyBytes('')
      setMaxStoredEvents('')
      setResponseMode('immediate')
      setRetryMax(String(DEFAULT_RETRY_MAX))
      setRetryWindow(String(DEFAULT_RETRY_WINDOW))
      setRetryInitial(String(DEFAULT_RETRY_INITIAL))
      setRetryMultiplier(String(DEFAULT_RETRY_MULTIPLIER))
      setStrictOrdering(false)
    }
  }, [mode, endpoint, bridgeToken, adminKey, user])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'settings') {
      onSaveAdminKey(keyDraft.trim())
      setCustomApiBase(apiBaseDraft.trim())
      onClose()
      return
    }
    if (!name.trim()) {
      setError('Name is required.')
      setEditTab('general')
      return
    }
    setBusy(true)
    try {
      const effectiveVisibility = !user ? 'public' : visibility
      if (mode === 'edit') {
        const payload: SaveEditInput = {
          name: name.trim(),
          forward_to: forwardTo.trim(),
          bridgeToken: token.trim(),
          is_active: isActive,
          visibility: effectiveVisibility,
          is_paused: isPaused,
          maintenance_reason: maintenanceReason.trim(),
          response_mode: responseMode,
          retry_max_attempts: parseInt(retryMax, 10) || DEFAULT_RETRY_MAX,
          retry_window_hours: parseInt(retryWindow, 10) || DEFAULT_RETRY_WINDOW,
          retry_initial_delay_seconds: parseInt(retryInitial, 10) || DEFAULT_RETRY_INITIAL,
          retry_backoff_multiplier:
            Number.isFinite(parseFloat(retryMultiplier)) && parseFloat(retryMultiplier) > 0
              ? parseFloat(retryMultiplier)
              : DEFAULT_RETRY_MULTIPLIER,
          strict_ordering: strictOrdering,
        }
        const rate = parseInt(rateLimit, 10)
        if (Number.isFinite(rate) && rate > 0) payload.rate_limit_per_minute = rate
        const body = parseInt(maxBodyBytes, 10)
        if (Number.isFinite(body) && body > 0) payload.max_body_bytes = body
        const eventsLimit = parseInt(maxStoredEvents, 10)
        if (Number.isFinite(eventsLimit) && eventsLimit > 0) payload.max_stored_events = eventsLimit
        await onSaveEdit(payload)
      } else {
        await onCreate({
          name: name.trim(),
          forward_to: forwardTo.trim(),
          visibility: effectiveVisibility,
        })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const title =
    mode === 'edit' ? 'Edit endpoint' : mode === 'new' ? 'New endpoint' : 'Settings'
  const description =
    mode === 'settings'
      ? 'Admin key is stored in this browser only.'
      : mode === 'new'
        ? 'Get a webhook URL. Optionally forward events to localhost through this browser.'
        : 'Update name, forward target, visibility, and bridge secret.'
  const modKey =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
      ? '⌘'
      : 'Ctrl'

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="flex w-full flex-col gap-0 overflow-visible p-0 sm:max-w-lg"
        showCloseButton
      >
        <DialogHeader className="border-b border-border px-4 py-4 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="typeset typeset-panel">{description}</div>
          </DialogDescription>
        </DialogHeader>

        {loading && mode === 'edit' ? (
          <div className="flex flex-col gap-4 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <form
            id={formId}
            ref={formRef}
            onSubmit={(e) => void handleSubmit(e)}
            className="flex flex-col"
          >
            <div className="flex flex-col gap-4 px-4 py-4">
              {mode === 'settings' ? (
                <>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>Device Identity</CardTitle>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Sent as <code>X-Device-ID</code>. Connects anonymous endpoints to this browser.
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="device-id">Device ID</FieldLabel>
                          <div className="flex gap-2">
                            <Input
                              id="device-id"
                              className="font-mono text-xs"
                              value={getDeviceID()}
                              readOnly
                            />
                            <CopyButton value={getDeviceID()} />
                          </div>
                          <FieldDescription>
                            Sign in to claim endpoints from this device into a permanent user account.
                          </FieldDescription>
                        </Field>
                      </FieldGroup>
                    </CardContent>
                  </Card>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>Master API key (Optional)</CardTitle>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Sent as <code>X-Admin-Key</code>. Used for backend CLI automations and scripts.
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="admin-key">Admin API key</FieldLabel>
                          <Input
                            id="admin-key"
                            className="font-mono text-xs"
                            value={keyDraft}
                            onChange={(e) => setKeyDraft(e.target.value)}
                            placeholder="Optional master admin key"
                          />
                        </Field>
                      </FieldGroup>
                    </CardContent>
                  </Card>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>API Server URL (Optional)</CardTitle>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Backend API host for Cloudflare preview or remote environments (e.g. <code>https://api.wireshed.dev</code>). Leave empty for same-origin.
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor="api-base-url">Backend URL</FieldLabel>
                          <Input
                            id="api-base-url"
                            className="font-mono text-xs"
                            value={apiBaseDraft}
                            onChange={(e) => setApiBaseDraft(e.target.value)}
                            placeholder="https://api.example.com"
                          />
                        </Field>
                      </FieldGroup>
                    </CardContent>
                  </Card>
                  <Card size="sm">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle>WireShed Interceptor Extension</CardTitle>
                        {interceptorActive ? (
                          <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/15 text-[10px] text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Connected
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500/40 bg-amber-500/15 text-[10px] text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Not Detected
                          </Badge>
                        )}
                      </div>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Bypasses browser CORS limitations and Chrome Private Network Access (PNA) restrictions when forwarding webhooks to localhost.
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="xs" variant="outline" className="gap-1.5">
                          <a href="/wireshed-interceptor.zip" download="wireshed-interceptor.zip">
                            <DownloadIcon className="size-3" />
                            <span>Download .zip</span>
                          </a>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => setInterceptorModalOpen(true)}
                        >
                          <PuzzleIcon className="size-3 text-sky-500" />
                          <span>Installation Guide</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>Retention</CardTitle>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Events older than 72 hours are pruned automatically.
                        </span>
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </>
              ) : mode === 'new' ? (
                <div className="space-y-4">
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="ep-name">Name</FieldLabel>
                      <div className="flex gap-2">
                        <Input
                          id="ep-name"
                          className="font-mono"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          autoFocus
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Generate memorable name"
                          onClick={applyMemorableName}
                        >
                          <RefreshCwIcon />
                        </Button>
                      </div>
                      <FieldDescription>
                        Optional refresh for a new memorable name (e.g. cosmic-falcon).
                      </FieldDescription>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="ep-slug">Slug</FieldLabel>
                      <Input
                        id="ep-slug"
                        className="font-mono"
                        value=""
                        disabled
                        placeholder="auto-generated"
                        readOnly
                      />
                      <FieldDescription>
                        Assigned on create. Senders POST to /h/ plus this slug.
                      </FieldDescription>
                    </Field>
                  </FieldGroup>

                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="ep-forward-preset">Forward preset</FieldLabel>
                      <Select
                        value={forwardPresetValue(forwardTo)}
                        onValueChange={(value) => {
                          if (!value || value === FORWARD_PRESET_CUSTOM) return
                          if (value === FORWARD_PRESET_NONE) {
                            setForwardTo('')
                            return
                          }
                          setForwardTo(value)
                        }}
                      >
                        <SelectTrigger id="ep-forward-preset" className="w-full">
                          <SelectValue placeholder="Choose preset" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value={FORWARD_PRESET_NONE}>
                              Not set (inspect only)
                            </SelectItem>
                            <SelectItem value={FORWARD_PRESET_3000}>
                              localhost:3000/webhooks
                            </SelectItem>
                            <SelectItem value={FORWARD_PRESET_8080}>
                              localhost:8080/webhooks
                            </SelectItem>
                            <SelectItem value={FORWARD_PRESET_CUSTOM}>
                              Custom URL
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="ep-forward">Forward to</FieldLabel>
                      <Input
                        id="ep-forward"
                        className="font-mono"
                        value={forwardTo}
                        onChange={(e) => setForwardTo(e.target.value)}
                        placeholder="optional — e.g. http://127.0.0.1:3000/webhooks"
                      />
                      <FieldDescription>
                        Leave empty to inspect only. Bridge must be connected for forwarding.
                      </FieldDescription>
                    </Field>
                  </FieldGroup>

                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="ep-visibility">Visibility</FieldLabel>
                      <Select
                        value={!user ? 'public' : visibility}
                        onValueChange={(val) => {
                          if (user) setVisibility(val as 'public' | 'private')
                        }}
                        disabled={!user}
                      >
                        <SelectTrigger id="ep-visibility" className="w-full">
                          <SelectValue placeholder="Visibility" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="public">Public — anyone with the link</SelectItem>
                          <SelectItem value="private" disabled={!user}>
                            Private — you, your org, or secret
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FieldDescription>
                        {!user
                          ? 'Sign in to create private endpoints. Unsigned creates are always public.'
                          : 'Who can open this in WireShed. Senders can always POST to the webhook URL.'}
                      </FieldDescription>
                    </Field>
                  </FieldGroup>
                </div>
              ) : (
                <Tabs
                  value={editTab}
                  onValueChange={setEditTab}
                  className="flex flex-col gap-3"
                >
                  <TabsList
                    variant="line"
                    className="flex h-auto w-full flex-wrap justify-start gap-1 border-b border-border pb-1"
                  >
                    <TabsTrigger value="general" className="text-xs">
                      General
                    </TabsTrigger>
                    <TabsTrigger value="bridge" className="text-xs">
                      Bridge
                    </TabsTrigger>
                    <TabsTrigger value="availability" className="text-xs">
                      Availability
                    </TabsTrigger>
                    <TabsTrigger value="limits" className="text-xs">
                      Limits
                    </TabsTrigger>
                    <TabsTrigger value="retries" className="text-xs">
                      Retries
                    </TabsTrigger>
                    <TabsTrigger value="ip" className="text-xs">
                      IP rules
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="general" className="mt-0 space-y-4">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-name">Name</FieldLabel>
                        <Input
                          id="ep-name"
                          className="font-mono"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          autoFocus
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-slug">Slug</FieldLabel>
                        <Input
                          id="ep-slug"
                          className="font-mono"
                          value={slug}
                          disabled
                          readOnly
                        />
                        <FieldDescription>
                          Fixed path segment for /h/…
                        </FieldDescription>
                      </Field>
                      <Field orientation="horizontal">
                        <Switch
                          id="ep-active"
                          checked={isActive}
                          onCheckedChange={setIsActive}
                        />
                        <FieldContent>
                          <FieldLabel htmlFor="ep-active">Active</FieldLabel>
                        </FieldContent>
                      </Field>
                    </FieldGroup>

                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-forward-preset">Forward preset</FieldLabel>
                        <Select
                          value={forwardPresetValue(forwardTo)}
                          onValueChange={(value) => {
                            if (!value || value === FORWARD_PRESET_CUSTOM) return
                            if (value === FORWARD_PRESET_NONE) {
                              setForwardTo('')
                              return
                            }
                            setForwardTo(value)
                          }}
                        >
                          <SelectTrigger id="ep-forward-preset" className="w-full">
                            <SelectValue placeholder="Choose preset" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value={FORWARD_PRESET_NONE}>
                                Not set (inspect only)
                              </SelectItem>
                              <SelectItem value={FORWARD_PRESET_3000}>
                                localhost:3000/webhooks
                              </SelectItem>
                              <SelectItem value={FORWARD_PRESET_8080}>
                                localhost:8080/webhooks
                              </SelectItem>
                              <SelectItem value={FORWARD_PRESET_CUSTOM}>
                                Custom URL
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-forward">Forward to</FieldLabel>
                        <Input
                          id="ep-forward"
                          className="font-mono"
                          value={forwardTo}
                          onChange={(e) => setForwardTo(e.target.value)}
                          placeholder="optional — e.g. http://127.0.0.1:3000/webhooks"
                        />
                      </Field>
                    </FieldGroup>

                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-visibility">Visibility</FieldLabel>
                        <Select
                          value={!user ? 'public' : visibility}
                          onValueChange={(val) => {
                            if (user) setVisibility(val as 'public' | 'private')
                          }}
                          disabled={!user}
                        >
                          <SelectTrigger id="ep-visibility" className="w-full">
                            <SelectValue placeholder="Visibility" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="public">Public — anyone with the link</SelectItem>
                            <SelectItem value="private" disabled={!user}>
                              Private — you, your org, or secret
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FieldDescription>
                          {!user
                            ? 'Sign in to create private endpoints. Unsigned creates are always public.'
                            : 'Who can open this in WireShed. Senders can always POST to the webhook URL.'}
                        </FieldDescription>
                      </Field>
                    </FieldGroup>
                  </TabsContent>

                  <TabsContent value="bridge" className="mt-0 space-y-3">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-token">Bridge secret</FieldLabel>
                        <Input
                          id="ep-token"
                          className="font-mono"
                          value={token}
                          onChange={(e) => setToken(e.target.value)}
                          placeholder="Paste if missing on this browser"
                        />
                      </Field>
                    </FieldGroup>
                  </TabsContent>

                  <TabsContent value="availability" className="mt-0 space-y-3">
                    <FieldGroup>
                      <Field orientation="horizontal">
                        <FieldContent>
                          <FieldLabel htmlFor="ep-paused">Paused</FieldLabel>
                          <FieldDescription>
                            Reject new ingest while paused. Existing events are retained.
                          </FieldDescription>
                        </FieldContent>
                        <Switch
                          id="ep-paused"
                          checked={isPaused}
                          onCheckedChange={setIsPaused}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-maint">Maintenance reason</FieldLabel>
                        <Input
                          id="ep-maint"
                          value={maintenanceReason}
                          onChange={(e) => setMaintenanceReason(e.target.value)}
                          placeholder="optional"
                        />
                      </Field>
                    </FieldGroup>
                  </TabsContent>

                  <TabsContent value="limits" className="mt-0 space-y-3">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-rate">Rate limit / minute</FieldLabel>
                        <Input
                          id="ep-rate"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={rateLimit}
                          onChange={(e) => setRateLimit(e.target.value)}
                          placeholder="leave empty to keep current"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-body">Max body bytes</FieldLabel>
                        <Input
                          id="ep-body"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={maxBodyBytes}
                          onChange={(e) => setMaxBodyBytes(e.target.value)}
                          placeholder="leave empty to keep current"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-max-events">Max stored events (FIFO limit)</FieldLabel>
                        <Input
                          id="ep-max-events"
                          type="number"
                          min={10}
                          className="font-mono"
                          value={maxStoredEvents}
                          onChange={(e) => setMaxStoredEvents(e.target.value)}
                          placeholder="leave empty to use global default (100)"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-response-mode">Response mode</FieldLabel>
                        <Select
                          value={responseMode}
                          onValueChange={(val) => {
                            if (val === 'immediate' || val === 'wait_for_forward') {
                              setResponseMode(val)
                            }
                          }}
                        >
                          <SelectTrigger id="ep-response-mode" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="immediate">Immediate 202</SelectItem>
                            <SelectItem value="wait_for_forward">Wait for forward</SelectItem>
                          </SelectContent>
                        </Select>
                      </Field>
                    </FieldGroup>
                  </TabsContent>

                  <TabsContent value="retries" className="mt-0 space-y-3">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="ep-retry-max">Max attempts</FieldLabel>
                        <Input
                          id="ep-retry-max"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={retryMax}
                          onChange={(e) => setRetryMax(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-retry-window">Window (hours)</FieldLabel>
                        <Input
                          id="ep-retry-window"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={retryWindow}
                          onChange={(e) => setRetryWindow(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-retry-initial">Initial delay (seconds)</FieldLabel>
                        <Input
                          id="ep-retry-initial"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={retryInitial}
                          onChange={(e) => setRetryInitial(e.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ep-retry-mult">Backoff multiplier</FieldLabel>
                        <Input
                          id="ep-retry-mult"
                          type="number"
                          min={1}
                          className="font-mono"
                          value={retryMultiplier}
                          onChange={(e) => setRetryMultiplier(e.target.value)}
                        />
                      </Field>
                      <Field orientation="horizontal">
                        <FieldContent>
                          <FieldLabel htmlFor="ep-strict">Strict ordering</FieldLabel>
                          <FieldDescription>
                            Hold newer events until older ones leave retry/queue.
                          </FieldDescription>
                        </FieldContent>
                        <Switch
                          id="ep-strict"
                          checked={strictOrdering}
                          onCheckedChange={setStrictOrdering}
                        />
                      </Field>
                      <p className="m-0 font-mono text-[11px] text-muted-foreground">
                        {formatBackoffPreview(
                          parseInt(retryInitial, 10) || DEFAULT_RETRY_INITIAL,
                          parseFloat(retryMultiplier) || DEFAULT_RETRY_MULTIPLIER,
                          parseInt(retryMax, 10) || DEFAULT_RETRY_MAX,
                        )}
                      </p>
                    </FieldGroup>
                  </TabsContent>

                  <TabsContent value="ip" className="mt-0 space-y-3">
                    {endpoint ? <IPRulesEditor endpointId={endpoint.id} /> : null}
                  </TabsContent>
                </Tabs>
              )}
              {error ? <p className="m-0 text-xs text-destructive">{error}</p> : null}
            </div>

            <DialogFooter className="flex-col gap-3 border-t border-border px-4 py-3 sm:flex-col">
              <div className="flex w-full gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : mode === 'edit'
                      ? 'Save'
                      : mode === 'new'
                        ? 'Create'
                        : 'Save'}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Kbd>Esc</Kbd>
                  <span>close</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <KbdGroup>
                    <Kbd>{modKey}</Kbd>
                    <Kbd>Enter</Kbd>
                  </KbdGroup>
                  <span>save</span>
                </span>
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
    <InterceptorModal open={interceptorModalOpen} onOpenChange={setInterceptorModalOpen} />
    </>
  )
}
