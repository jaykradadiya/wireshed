import { useEffect, useId, useRef, useState } from 'react'
import { RefreshCwIcon } from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { generateUniqueEndpointName } from '../../lib/memorableNames'
import { getDeviceID } from '../../lib/auth'
import { CopyButton } from '../ui/CopyButton'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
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

type Mode = 'edit' | 'new' | 'settings'

const FORWARD_PRESET_NONE = 'none'
const FORWARD_PRESET_3000 = 'http://127.0.0.1:3000/webhooks'
const FORWARD_PRESET_8080 = 'http://127.0.0.1:8080/webhooks'
const FORWARD_PRESET_CUSTOM = 'custom'

type Props = {
  mode: Mode
  endpoint: Endpoint | null
  endpoints?: readonly Endpoint[]
  user?: User | null
  bridgeToken: string
  adminKey: string
  loading?: boolean
  onClose: () => void
  onSaveEdit: (input: {
    name: string
    forward_to: string
    bridgeToken: string
    is_active: boolean
    visibility?: 'public' | 'private'
    custom_response_code?: number
    custom_response_body?: string
  }) => Promise<void>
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
  const [keyDraft, setKeyDraft] = useState(adminKey)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [openSections, setOpenSections] = useState<string[]>(['general'])

  function applyMemorableName() {
    setName(generateUniqueEndpointName(existingNameKeys(endpoints)))
  }

  useEffect(() => {
    setError(null)
    setBusy(false)
    setKeyDraft(adminKey)
    setOpenSections(mode === 'settings' ? ['security'] : ['general'])
    if (mode === 'edit' && endpoint) {
      setName(endpoint.name)
      setSlug(endpoint.slug)
      setForwardTo(endpoint.forward_to)
      setToken(bridgeToken)
      setIsActive(endpoint.is_active)
      setVisibility(endpoint.visibility || 'public')
      return
    }
    if (mode === 'new') {
      setName(generateUniqueEndpointName(existingNameKeys(endpoints)))
      setSlug('')
      setForwardTo('')
      setToken('')
      setIsActive(true)
      setVisibility('public')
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
      onClose()
      return
    }
    if (!name.trim()) {
      setError('Name is required.')
      setOpenSections((current) =>
        current.includes('general') ? current : [...current, 'general'],
      )
      return
    }
    setBusy(true)
    try {
      const effectiveVisibility = !user ? 'public' : visibility
      if (mode === 'edit') {
        await onSaveEdit({
          name: name.trim(),
          forward_to: forwardTo.trim(),
          bridgeToken: token.trim(),
          is_active: isActive,
          visibility: effectiveVisibility,
        })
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
        ? 'Create a public webhook URL and optional localhost forward target.'
        : 'Update name, forward target, and bridge token.'
  const modKey =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
      ? '⌘'
      : 'Ctrl'

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="flex max-h-[min(90vh,40rem)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
        showCloseButton
      >
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 text-left">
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
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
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
                      <CardTitle>Retention</CardTitle>
                      <CardDescription>
                        <span className="typeset typeset-panel">
                          Events older than 72 hours are pruned automatically.
                        </span>
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </>
              ) : (
                <Accordion
                  type="multiple"
                  value={openSections}
                  onValueChange={setOpenSections}
                  className="rounded-xl border border-border px-3"
                >
                  <AccordionItem value="general">
                    <AccordionTrigger>General</AccordionTrigger>
                    <AccordionContent>
                      <Card size="sm" className="border-0 shadow-none ring-0">
                        <CardHeader className="px-0 pt-0">
                          <CardDescription>
                            <span className="typeset typeset-panel">
                              Name and slug for the public webhook path.
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="px-0 pb-0">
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
                                {mode === 'new' ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    aria-label="Generate memorable name"
                                    onClick={applyMemorableName}
                                  >
                                    <RefreshCwIcon />
                                  </Button>
                                ) : null}
                              </div>
                              {mode === 'new' ? (
                                <FieldDescription>
                                  Docker-style memorable name (e.g. cosmic-falcon).
                                </FieldDescription>
                              ) : null}
                            </Field>
                            <Field>
                              <FieldLabel htmlFor="ep-slug">Slug</FieldLabel>
                              <Input
                                id="ep-slug"
                                className="font-mono"
                                value={mode === 'edit' ? slug : ''}
                                disabled
                                placeholder={mode === 'new' ? 'auto-generated' : undefined}
                                readOnly
                              />
                              <FieldDescription>
                                {mode === 'edit'
                                  ? 'Slug is fixed after create.'
                                  : 'Server automatically assigns a secure, unique URL-safe slug.'}
                              </FieldDescription>
                            </Field>
                            {mode === 'edit' ? (
                              <Field orientation="horizontal">
                                <Switch
                                  id="ep-active"
                                  checked={isActive}
                                  onCheckedChange={setIsActive}
                                />
                                <FieldContent>
                                  <FieldLabel htmlFor="ep-active">Active</FieldLabel>
                                  <FieldDescription>
                                    Inactive endpoints stop accepting new webhooks.
                                  </FieldDescription>
                                </FieldContent>
                              </Field>
                            ) : null}
                          </FieldGroup>
                        </CardContent>
                      </Card>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="forward">
                    <AccordionTrigger>Forward</AccordionTrigger>
                    <AccordionContent>
                      <Card size="sm" className="border-0 shadow-none ring-0">
                        <CardHeader className="px-0 pt-0">
                          <CardDescription>
                            <span className="typeset typeset-panel">
                              Optional localhost URL the browser bridge should{' '}
                              <code>fetch()</code>. Leave unset to inspect only.
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="px-0 pb-0">
                          <FieldGroup>
                            <Field>
                              <FieldLabel htmlFor="ep-forward-preset">Preset</FieldLabel>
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
                        </CardContent>
                      </Card>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="security">
                    <AccordionTrigger>Security</AccordionTrigger>
                    <AccordionContent>
                      <Card size="sm" className="border-0 shadow-none ring-0">
                        <CardHeader className="px-0 pt-0">
                          <CardDescription>
                            <span className="typeset typeset-panel">
                              Bridge token authenticates the browser WebSocket.
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="px-0 pb-0">
                          <FieldGroup>
                            {mode === 'edit' ? (
                              <Field>
                                <FieldLabel htmlFor="ep-token">Bridge token</FieldLabel>
                                <Input
                                  id="ep-token"
                                  className="font-mono"
                                  value={token}
                                  onChange={(e) => setToken(e.target.value)}
                                  placeholder="secret_key from create"
                                />
                                <FieldDescription>
                                  Paste the <code>secret_key</code> shown once at create.
                                </FieldDescription>
                              </Field>
                            ) : (
                              <div className="typeset typeset-panel text-muted-foreground">
                                <p>
                                  A bridge token is generated when you create the endpoint.
                                  Copy it from the toast after create.
                                </p>
                              </div>
                            )}
                          </FieldGroup>
                        </CardContent>
                      </Card>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="governance">
                    <AccordionTrigger>Access & Visibility</AccordionTrigger>
                    <AccordionContent>
                      <Card size="sm" className="border-0 shadow-none ring-0">
                        <CardHeader className="px-0 pt-0">
                          <CardDescription>
                            <span className="typeset typeset-panel">
                              Configure endpoint visibility and access permissions.
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="px-0 pb-0">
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
                                  <SelectItem value="public">Public (Open access)</SelectItem>
                                  <SelectItem value="private" disabled={!user}>
                                    Private (Requires Sign In)
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <FieldDescription>
                                {!user
                                  ? 'Sign in to create private webhooks. Unauthenticated endpoints are always public.'
                                  : 'Private endpoints require an endpoint token or owner authentication.'}
                              </FieldDescription>
                            </Field>
                          </FieldGroup>
                        </CardContent>
                      </Card>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              )}
              {error ? <p className="m-0 text-xs text-destructive">{error}</p> : null}
            </div>

            <DialogFooter className="shrink-0 flex-col gap-3 sm:flex-col">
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
  )
}
