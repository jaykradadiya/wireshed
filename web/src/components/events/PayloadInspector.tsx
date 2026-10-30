import { useEffect, useState } from 'react'
import {
  AlertCircleIcon,
  Loader2Icon,
  MousePointerClickIcon,
  RadioTowerIcon,
  RotateCcwIcon,
} from 'lucide-react'
import type { ForwardingStatus, TunnelAck, WebhookEventView } from '../../types'
import { byteSize, formatBytes } from '../../lib/bytes'
import {
  attemptCapHint,
  displayForwardStatus,
  forwardLooksFailed,
  INGEST_ACK_NOTE,
  INGEST_ACK_TAB_LABEL,
  INGEST_STATUS_CODE,
  ingestResponseBody,
  ingestResponseHeaders,
  isInspectOnlyError,
} from '../../lib/forwarding'
import { contentTypeLabel, methodBadgeClass, queryParamEntries, statusBadgeClass } from '../../lib/requestInspect'
import { JsonBodyPanel } from './JsonBodyPanel'
import { HeadersTable, KeyValueTable } from './KeyValueTable'
import { CopyButton } from '../ui/CopyButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

type Props = {
  item: WebhookEventView | null
  loading?: boolean
  detailError?: string | null
  canReplay: boolean
  replayReason: string
  isReplaying?: boolean
  onReplay: () => void
}

function asRecord(value: Record<string, string> | string | undefined): Record<string, string> {
  if (!value) return {}
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const out: Record<string, string> = {}
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          out[k] = typeof v === 'string' ? v : String(v)
        }
        return out
      }
    } catch {
      return {}
    }
    return {}
  }
  return value
}

function httpBadgeVariant(
  status: number | null,
): 'secondary' | 'outline' | 'destructive' {
  if (status === null) return 'outline'
  if (status >= 200 && status < 300) return 'secondary'
  if (status >= 400) return 'destructive'
  return 'outline'
}

function forwardBadgeVariant(
  status: ForwardingStatus,
  failed: boolean,
): 'secondary' | 'outline' | 'destructive' {
  if (failed) return 'destructive'
  switch (status) {
    case 'FORWARDED':
      return 'secondary'
    case 'FAILED':
      return 'destructive'
    case 'FORWARDING':
    case 'QUEUED':
      return 'outline'
    default:
      return 'outline'
  }
}

const compactDateFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

const longDateFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function formatDateCompact(iso: string): string {
  return compactDateFormatter.format(new Date(iso))
}

function formatDateLong(iso: string): string {
  return longDateFormatter.format(new Date(iso))
}

function resolveRawBody(event: WebhookEventView['event']): string {
  if (typeof event.raw_body === 'string' && event.raw_body.length > 0) {
    return event.raw_body
  }
  if (event.body !== undefined && event.body !== null) {
    if (typeof event.body === 'string') return event.body
    try {
      return JSON.stringify(event.body)
    } catch {
      return String(event.body)
    }
  }
  return ''
}

function latestAck(item: WebhookEventView): TunnelAck | null {
  if (item.acks.length === 0) return null
  return item.acks[item.acks.length - 1] ?? null
}

function SummaryStrip({ item, ack }: { item: WebhookEventView; ack: TunnelAck | null }) {
  const requestSize = byteSize(resolveRawBody(item.event))
  const attempts = item.event.attempt_count
  const attemptLabel =
    attempts === 1 ? '1 attempt' : `${attempts} attempts`
  const inspectOnly = isInspectOnlyError(item.event.last_error)
  const forwardStatus = displayForwardStatus(
    item.event.forwarding_status,
    attempts,
    item.event.last_error,
  )
  const forwardFailed = forwardLooksFailed(
    item.event.forwarding_status,
    attempts,
    item.event.last_error,
    ack?.status_code ?? null,
  )

  return (
    <div className="shrink-0 overflow-x-auto border-b border-border bg-card">
      <div className="flex min-w-max items-center gap-x-5 px-3 py-2 text-xs">
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Accepted
          </span>
          <Badge
            variant={httpBadgeVariant(INGEST_STATUS_CODE)}
            className="rounded-md font-mono text-[11px]"
          >
            {INGEST_STATUS_CODE}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Forward
          </span>
          <Badge
            variant={forwardBadgeVariant(forwardStatus, forwardFailed)}
            className="rounded-md font-mono text-[11px]"
          >
            {forwardStatus}
            {attempts > 0 ? ` · ${attemptLabel}` : ''}
          </Badge>
          {ack?.status_code != null ? (
            <Badge
              variant="outline"
              className={cn(
                'rounded-md font-mono text-[11px] border',
                statusBadgeClass(ack.status_code),
              )}
            >
              upstream {ack.status_code}
            </Badge>
          ) : null}
          {item.event.last_error ? (
            <span
              className={cn(
                'max-w-[220px] truncate font-mono text-[10px]',
                inspectOnly ? 'text-muted-foreground' : 'text-destructive',
              )}
            >
              {item.event.last_error}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Duration
          </span>
          <span className="font-mono tabular-nums text-foreground">
            {ack ? `${ack.duration_ms} ms` : '—'}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Size
          </span>
          <span className="font-mono tabular-nums text-foreground">{formatBytes(requestSize)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Date
          </span>
          <span className="font-mono tabular-nums text-foreground">
            {formatDateCompact(item.event.received_at)}
          </span>
        </div>
      </div>
    </div>
  )
}

function RequestPanel({ item }: { item: WebhookEventView }) {
  const headers = asRecord(item.event.headers)
  const queryParams = queryParamEntries(item.event.query_params)
  const rawBody = resolveRawBody(item.event)
  const size = formatBytes(byteSize(rawBody))
  const inspectOnly = isInspectOnlyError(item.event.last_error)
  const forwardStatus = displayForwardStatus(
    item.event.forwarding_status,
    item.event.attempt_count,
    item.event.last_error,
  )
  const forwardFailed = forwardLooksFailed(
    item.event.forwarding_status,
    item.event.attempt_count,
    item.event.last_error,
    item.status_code,
  )

  return (
    <div className="@container flex flex-col gap-3">
      <div className="grid gap-3 @min-[480px]:grid-cols-2">
        <KeyValueTable
          title="Details"
          rows={[
            { label: 'ID', value: item.event.id, copyValue: item.event.id },
            { label: 'URL', value: item.event.path, copyValue: item.event.path },
            {
              label: 'Method',
              value: (
                <span
                  className={cn(
                    'inline-flex shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider border leading-none',
                    methodBadgeClass(item.event.method),
                  )}
                >
                  {item.event.method}
                </span>
              ),
            },
            {
              label: 'Content-Type',
              value: (
                <span className="font-mono text-xs">{contentTypeLabel(item.event.content_type)}</span>
              ),
              copyValue:
                item.event.content_type && item.event.content_type.trim()
                  ? item.event.content_type
                  : undefined,
            },
            {
              label: 'Accepted',
              value: (
                <Badge
                  variant={httpBadgeVariant(INGEST_STATUS_CODE)}
                  className="rounded-md font-mono text-[11px]"
                >
                  {INGEST_STATUS_CODE}
                </Badge>
              ),
            },
            { label: 'Date', value: formatDateLong(item.event.received_at) },
            { label: 'Size', value: size },
            {
              label: 'Source IP',
              value: item.event.ip_address ?? '—',
              copyValue: item.event.ip_address ?? undefined,
            },
            {
              label: 'Forwarding',
              value: (
                <Badge
                  variant={forwardBadgeVariant(forwardStatus, forwardFailed)}
                  className="rounded-md font-mono text-[11px]"
                >
                  {forwardStatus}
                </Badge>
              ),
            },
            { label: 'Attempts', value: String(item.event.attempt_count) },
            ...(item.event.last_error
              ? [
                  {
                    label: inspectOnly ? 'Info' : 'Error',
                    value: (
                      <span className={inspectOnly ? 'text-muted-foreground' : 'text-destructive'}>
                        {item.event.last_error}
                      </span>
                    ),
                    copyValue: item.event.last_error,
                  },
                ]
              : []),
          ]}
        />
        <HeadersTable title="Request Headers" headers={headers} />
      </div>
      <HeadersTable title="Query Params" headers={queryParams} />
      <JsonBodyPanel title="Request Body" rawBody={rawBody} />
    </div>
  )
}

function AttemptPicker({
  acks,
  selectedId,
  onSelect,
}: {
  acks: readonly TunnelAck[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  if (acks.length <= 1) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {acks.map((ack, index) => {
        const active = ack.id === selectedId
        const label = `#${index + 1} · ${ack.status_code ?? 'err'} · ${ack.duration_ms}ms`
        return (
          <Button
            key={ack.id}
            type="button"
            size="xs"
            variant={active ? 'secondary' : 'outline'}
            className="cursor-pointer font-mono text-[11px] tabular-nums transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-ring"
            onClick={() => onSelect(ack.id)}
          >
            {label}
          </Button>
        )
      })}
    </div>
  )
}

function EmptyForwardState({ item }: { item: WebhookEventView }) {
  const inspectOnly = isInspectOnlyError(item.event.last_error)
  const capHint = attemptCapHint(item.event.attempt_count, item.event.forwarding_status)
  return (
    <div className="flex min-h-48 py-8 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground shadow-xs">
        <RadioTowerIcon className="size-5" aria-hidden="true" />
      </div>
      <div className="max-w-md space-y-1">
        <p className="text-xs font-semibold text-foreground">
          {inspectOnly ? 'Forwarding Not Configured' : 'No Delivery Recorded'}
        </p>
        <p className="text-xs text-muted-foreground">
          {inspectOnly
            ? 'Set forward_to on the endpoint to deliver this webhook to localhost.'
            : capHint
              ? capHint
              : 'No localhost delivery yet.'}
        </p>
        {item.event.last_error && !capHint ? (
          <p
            className={cn(
              'mt-2 rounded border px-2 py-1 font-mono text-[11px]',
              inspectOnly
                ? 'border-border bg-muted/50 text-muted-foreground'
                : 'border-destructive/30 bg-destructive/10 text-destructive',
            )}
          >
            {item.event.last_error}
          </p>
        ) : null}
      </div>
    </div>
  )
}

function ResponsePanel({ item }: { item: WebhookEventView }) {
  const body = ingestResponseBody(item.event.id)
  const headers = ingestResponseHeaders()

  return (
    <div className="@container flex flex-col gap-3">
      <p className="m-0 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        {INGEST_ACK_NOTE}
      </p>
      <div className="grid gap-3 @min-[480px]:grid-cols-2">
        <KeyValueTable
          title="Ingest Acknowledgment"
          rows={[
            {
              label: 'Status',
              value: (
                <Badge
                  variant={httpBadgeVariant(INGEST_STATUS_CODE)}
                  className="rounded-md font-mono text-[11px]"
                >
                  {INGEST_STATUS_CODE} Accepted
                </Badge>
              ),
            },
            {
              label: 'Event ID',
              value: item.event.id,
              copyValue: item.event.id,
            },
            { label: 'Date', value: formatDateLong(item.event.received_at) },
            {
              label: 'Body',
              value: formatBytes(byteSize(body)),
            },
          ]}
        />
        <HeadersTable title="Ingest Response Headers" headers={headers} />
      </div>
      <JsonBodyPanel title="Ingest Response Body" rawBody={body} />
    </div>
  )
}

function DeliveryPanel({
  item,
  ack,
  acks,
  onSelectAck,
}: {
  item: WebhookEventView
  ack: TunnelAck | null
  acks: readonly TunnelAck[]
  onSelectAck: (id: string) => void
}) {
  if (!ack) {
    return <EmptyForwardState item={item} />
  }

  const requestHeaders = asRecord(item.event.headers)
  const rawBody = resolveRawBody(item.event)
  const responseHeaders = asRecord(ack.response_headers)
  const responseBody = ack.response_body ?? ''

  return (
    <div className="@container flex flex-col gap-3">
      <AttemptPicker acks={acks} selectedId={ack.id} onSelect={onSelectAck} />

      <div className="grid gap-3 @min-[480px]:grid-cols-2">
        <KeyValueTable
          title="Forward Request"
          rows={[
            {
              label: 'Target',
              value: ack.endpoint_target,
              copyValue: ack.endpoint_target,
            },
            {
              label: 'Method',
              value: (
                <span
                  className={cn(
                    'inline-flex shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider border leading-none',
                    methodBadgeClass(item.event.method),
                  )}
                >
                  {item.event.method}
                </span>
              ),
            },
            {
              label: 'Size',
              value: formatBytes(byteSize(rawBody)),
            },
            { label: 'Attempted', value: formatDateLong(ack.attempted_at) },
            { label: 'Duration', value: `${ack.duration_ms} ms` },
          ]}
        />
        <HeadersTable title="Request Headers" headers={requestHeaders} />
      </div>

      <JsonBodyPanel title="Request Body" rawBody={rawBody} />

      <div className="grid gap-3 @min-[480px]:grid-cols-2">
        <KeyValueTable
          title="Upstream Response"
          rows={[
            {
              label: 'Status',
              value: (
                <Badge
                  variant="outline"
                  className={cn(
                    'rounded-md font-mono text-[11px] border',
                    statusBadgeClass(ack.status_code),
                  )}
                >
                  {ack.status_code ?? '—'}
                </Badge>
              ),
            },
            {
              label: 'From',
              value: ack.endpoint_target,
              copyValue: ack.endpoint_target,
            },
            { label: 'Duration', value: `${ack.duration_ms} ms` },
            ...(ack.error
              ? [
                  {
                    label: isInspectOnlyError(ack.error) ? 'Info' : 'Error',
                    value: (
                      <span
                        className={
                          isInspectOnlyError(ack.error)
                            ? 'text-muted-foreground'
                            : 'text-destructive'
                        }
                      >
                        {ack.error}
                      </span>
                    ),
                    copyValue: ack.error,
                  },
                ]
              : []),
          ]}
        />
        <HeadersTable title="Response Headers" headers={responseHeaders} />
      </div>

      <JsonBodyPanel title="Response Body" rawBody={responseBody} />
    </div>
  )
}

function useSelectedAck(acks: readonly TunnelAck[]): {
  ack: TunnelAck | null
  selectAck: (id: string) => void
} {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    if (acks.length === 0) {
      setSelectedId(null)
      return
    }
    const last = acks[acks.length - 1]
    setSelectedId((prev) => {
      if (prev && acks.some((a) => a.id === prev)) return prev
      return last?.id ?? null
    })
  }, [acks])

  const ack = acks.find((a) => a.id === selectedId) ?? acks[acks.length - 1] ?? null
  return { ack, selectAck: setSelectedId }
}

export function PayloadInspector({
  item,
  loading,
  detailError,
  canReplay,
  replayReason,
  isReplaying = false,
  onReplay,
}: Props) {
  if (!item && loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/30 p-6 text-center text-muted-foreground">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <p className="text-xs font-medium text-foreground">Loading event…</p>
      </div>
    )
  }

  if (!item && detailError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-destructive/5 p-6 text-center">
        <div className="flex size-9 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive shadow-xs">
          <AlertCircleIcon className="size-4.5" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold text-destructive">Failed to load event</p>
        <p className="max-w-sm font-mono text-[11px] text-destructive/90">{detailError}</p>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2.5 bg-muted/30 p-6 text-center text-muted-foreground">
        <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-xs">
          <MousePointerClickIcon className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-foreground">No message selected</p>
          <p className="max-w-xs text-[11px] text-muted-foreground">
            Select a message from the list on the left to inspect headers, payload, and delivery traces.
          </p>
        </div>
      </div>
    )
  }

  return (
    <PayloadInspectorBody
      item={item}
      loading={loading}
      detailError={detailError}
      canReplay={canReplay}
      replayReason={replayReason}
      isReplaying={isReplaying}
      onReplay={onReplay}
    />
  )
}

function PayloadInspectorBody({
  item,
  loading,
  detailError,
  canReplay,
  replayReason,
  isReplaying = false,
  onReplay,
}: {
  item: WebhookEventView
  loading?: boolean
  detailError?: string | null
  canReplay: boolean
  replayReason: string
  isReplaying?: boolean
  onReplay: () => void
}) {
  const summaryAck = latestAck(item)
  const acks = item.acks
  const { ack, selectAck } = useSelectedAck(acks)
  const capHint = attemptCapHint(item.event.attempt_count, item.event.forwarding_status)

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-muted/30">
      {loading ? (
        <div className="shrink-0 border-b border-border bg-muted/30 px-3 py-1 font-mono text-[11px] text-muted-foreground">
          Refreshing detail…
        </div>
      ) : null}
      {detailError ? (
        <div className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-3 py-1 text-[11px] text-destructive">
          Detail refresh failed: {detailError}
        </div>
      ) : null}
      <Tabs defaultValue="request" className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden">
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-3">
          <TabsList variant="line" className="h-auto gap-0 bg-transparent p-0">
            <TabsTrigger value="request" className="rounded-none px-3 py-2.5 text-xs">
              Request
            </TabsTrigger>
            <TabsTrigger value="response" className="rounded-none px-3 py-2.5 text-xs">
              {INGEST_ACK_TAB_LABEL}
            </TabsTrigger>
            <TabsTrigger value="delivery" className="rounded-none px-3 py-2.5 text-xs">
              Delivery
              {acks.length > 0 ? (
                <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                  {acks.length}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
          <div className="ml-auto mb-0.5 flex items-center gap-2">
            <CopyButton value={item.event.id} label="Copy ID" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canReplay || isReplaying}
                  onClick={onReplay}
                  className="cursor-pointer gap-1.5 transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {isReplaying ? (
                    <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcwIcon className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{isReplaying ? 'Replaying…' : 'Replay to Localhost'}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isReplaying ? 'Forward in-flight to localhost' : replayReason}</TooltipContent>
            </Tooltip>
          </div>
        </div>

        <SummaryStrip item={item} ack={summaryAck} />
        {capHint ? (
          <div className="shrink-0 border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
            {capHint}
          </div>
        ) : null}

        <TabsContent
          value="request"
          className="mt-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 data-[state=inactive]:hidden"
        >
          <RequestPanel item={item} />
        </TabsContent>
        <TabsContent
          value="response"
          className="mt-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 data-[state=inactive]:hidden"
        >
          <ResponsePanel item={item} />
        </TabsContent>
        <TabsContent
          value="delivery"
          className="mt-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 data-[state=inactive]:hidden"
        >
          <DeliveryPanel item={item} ack={ack} acks={acks} onSelectAck={selectAck} />
          <section className="mt-4 rounded-lg border border-border bg-card p-3">
            <h3 className="mb-2 text-xs font-semibold">Forwarding trace</h3>
            {item.timeline.length ? (
              <ol className="space-y-2">
                {item.timeline.map((entry) => {
                  const metadata = entry.metadata ?? {}
                  return (
                    <li key={entry.id} className="border-l-2 border-primary/30 pl-2.5">
                      <div className="flex flex-wrap justify-between gap-x-3 text-[11px]">
                        <span className="font-semibold">{entry.type.replaceAll('_', ' ')}</span>
                        <time className="text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</time>
                      </div>
                      {entry.message ? <p className="mt-0.5 text-[11px] text-muted-foreground">{entry.message}</p> : null}
                      {typeof metadata.status_code === 'number' || typeof metadata.duration_ms === 'number' || typeof metadata.error === 'string' ? (
                        <p className="mt-0.5 break-words font-mono text-[10px] text-muted-foreground">
                          {[metadata.status_code != null && `status ${metadata.status_code}`, metadata.duration_ms != null && `${metadata.duration_ms}ms`, metadata.error].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            ) : <p className="text-[11px] text-muted-foreground">No forwarding trace recorded yet.</p>}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  )
}
