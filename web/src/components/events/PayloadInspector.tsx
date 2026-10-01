import { useMemo, useState, type ReactNode } from 'react'
import type { TunnelAck, WebhookEventView } from '../../types'
import { tryHighlightJson } from '../../lib/jsonHighlight'
import { CopyButton } from '../ui/CopyButton'

type Mode = 'request' | 'response'

type Props = {
  item: WebhookEventView | null
  loading?: boolean
  canReplay: boolean
  onReplay: () => void
}

function asRecord(value: Record<string, string> | string): Record<string, string> {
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

function statusBadgeClass(status: number | null): string {
  if (status === null) return 'bg-zinc-100 text-zinc-500'
  if (status >= 200 && status < 300) return 'bg-emerald-50 text-emerald-700'
  if (status >= 400 && status < 500) return 'bg-orange-50 text-orange-700'
  if (status >= 500) return 'bg-red-100 text-red-800'
  return 'bg-zinc-100 text-zinc-600'
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function DetailRow({
  label,
  children,
  copyValue,
}: {
  label: string
  children: ReactNode
  copyValue?: string
}) {
  return (
    <div className="grid grid-cols-[88px_1fr_auto] items-start gap-2 border-b border-zinc-100 py-1.5 last:border-b-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="m-0 min-w-0 break-all font-mono text-xs text-zinc-800">{children}</dd>
      {copyValue ? <CopyButton value={copyValue} label="Copy" /> : <span />}
    </div>
  )
}

function HeadersPanel({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers)
  if (entries.length === 0) {
    return <p className="m-0 text-sm text-zinc-500">No headers.</p>
  }
  return (
    <dl className="m-0">
      {entries.map(([key, value]) => (
        <div
          key={key}
          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] items-start gap-2 border-b border-zinc-100 py-1.5 last:border-b-0 hover:bg-zinc-50"
        >
          <dt className="truncate font-mono text-[11px] font-medium uppercase text-zinc-500">{key}</dt>
          <dd className="m-0 break-all font-mono text-xs text-zinc-800">{value}</dd>
          <CopyButton value={value} />
        </div>
      ))}
    </dl>
  )
}

function resolveRawBody(event: WebhookEventView['event']): string {
  if (typeof event.raw_body === 'string' && event.raw_body.length > 0) {
    return event.raw_body
  }
  if (event.body !== undefined && event.body !== null) {
    if (typeof event.body === 'string') return event.body
    try {
      return JSON.stringify(event.body, null, 2)
    } catch {
      return String(event.body)
    }
  }
  return ''
}

function JsonBodyPanel({ title, rawBody }: { title: string; rawBody: string }) {
  const [raw, setRaw] = useState(false)
  const highlighted = useMemo(() => {
    if (!rawBody) return null
    return tryHighlightJson(rawBody)
  }, [rawBody])

  return (
    <section className="border border-zinc-200 bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-3 py-2">
        <h3 className="m-0 text-sm font-semibold text-zinc-900">{title}</h3>
        <div className="flex items-center gap-2">
          {highlighted ? (
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-600">
              <input
                type="checkbox"
                checked={raw}
                onChange={(e) => setRaw(e.target.checked)}
                className="accent-zinc-900"
              />
              Raw?
            </label>
          ) : null}
          {rawBody ? <CopyButton value={rawBody} /> : null}
        </div>
      </div>
      <div className="max-h-[min(60vh,520px)] overflow-auto">
        {!rawBody ? (
          <p className="m-0 px-3 py-4 text-sm text-zinc-500">No body.</p>
        ) : raw || !highlighted ? (
          <pre className="m-0 whitespace-pre-wrap p-3 font-mono text-xs text-zinc-800">{rawBody}</pre>
        ) : (
          <pre className="m-0 whitespace-pre p-3 font-mono text-xs text-zinc-800">{highlighted}</pre>
        )}
      </div>
    </section>
  )
}

function ResponsePanel({ ack }: { ack: TunnelAck | null }) {
  if (!ack) {
    return (
      <div className="flex h-full items-center justify-center border border-zinc-200 bg-white text-sm text-zinc-500">
        No localhost tunnel response yet.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-[420px] flex-col gap-3 overflow-auto">
      <section className="shrink-0 border border-zinc-200 bg-white p-3">
        <h3 className="mb-2 mt-0 text-sm font-semibold text-zinc-900">Localhost Tunnel Ack</h3>
        <dl className="m-0">
          <DetailRow label="Status">
            <span
              className={`inline-block px-1.5 py-0.5 text-[11px] font-medium ${statusBadgeClass(ack.status_code)}`}
            >
              {ack.status_code ?? '—'}
            </span>
          </DetailRow>
          <DetailRow label="Duration">{ack.duration_ms}ms</DetailRow>
          <DetailRow label="Target" copyValue={ack.endpoint_target}>
            {ack.endpoint_target}
          </DetailRow>
          <DetailRow label="Attempted">{formatDate(ack.attempted_at)}</DetailRow>
          {ack.error ? (
            <DetailRow label="Error" copyValue={ack.error}>
              <span className="text-red-600">{ack.error}</span>
            </DetailRow>
          ) : null}
        </dl>
      </section>
      {ack.response_body ? (
        <JsonBodyPanel title="Response Body" rawBody={ack.response_body} />
      ) : (
        <section className="border border-zinc-200 bg-white px-3 py-4 text-sm text-zinc-500">
          No response body.
        </section>
      )}
    </div>
  )
}

export function PayloadInspector({ item, loading, canReplay, onReplay }: Props) {
  const [mode, setMode] = useState<Mode>('request')

  if (!item && loading) {
    return (
      <div className="flex h-full items-center justify-center bg-zinc-50 text-sm text-zinc-500">
        Loading event…
      </div>
    )
  }

  if (!item) {
    return (
      <div className="flex h-full items-center justify-center bg-zinc-50 text-sm text-zinc-500">
        Select a message to inspect.
      </div>
    )
  }

  const headers = asRecord(item.event.headers)
  const ack = item.acks[0] ?? null

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-50">
      {loading ? (
        <div className="shrink-0 border-b border-zinc-200 bg-zinc-50 px-3 py-1 font-mono text-[11px] text-zinc-500">
          Refreshing detail…
        </div>
      ) : null}
      <div className="flex shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3">
        {(
          [
            { id: 'request' as const, label: 'Request' },
            { id: 'response' as const, label: 'Response' },
          ] as const
        ).map((tab) => {
          const active = mode === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`border-b-2 px-3 py-2.5 text-xs ${
                active
                  ? 'border-zinc-900 font-semibold text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
        <div className="ml-auto mb-0.5 flex items-center gap-2">
          <CopyButton value={item.event.id} label="Copy ID" />
          <button
            type="button"
            disabled={!canReplay}
            title={
              canReplay
                ? 'Resend to forward location'
                : 'Requires bridge connected, forwarding on, and forward_to set'
            }
            onClick={onReplay}
            className="border border-zinc-900 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Replay to Localhost
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        {mode === 'request' ? (
          <div className="flex flex-col gap-3">
            <div className="grid shrink-0 gap-3 lg:grid-cols-2">
              <section className="border border-zinc-200 bg-white p-3">
                <h3 className="mb-2 mt-0 text-sm font-semibold text-zinc-900">Details</h3>
                <dl className="m-0">
                  <DetailRow label="ID" copyValue={item.event.id}>
                    {item.event.id}
                  </DetailRow>
                  <DetailRow label="URL" copyValue={item.event.path}>
                    {item.event.path}
                  </DetailRow>
                  <DetailRow label="Method">{item.event.method}</DetailRow>
                  <DetailRow label="Date">{formatDate(item.event.received_at)}</DetailRow>
                  <DetailRow
                    label="IP"
                    copyValue={item.event.ip_address ?? undefined}
                  >
                    {item.event.ip_address ?? '—'}
                  </DetailRow>
                  <DetailRow label="Status">
                    <span
                      className={`inline-block px-1.5 py-0.5 text-[11px] font-medium ${statusBadgeClass(item.status_code)}`}
                    >
                      {item.status_code ?? item.event.forwarding_status}
                    </span>
                  </DetailRow>
                  {item.event.last_error ? (
                    <DetailRow label="Error" copyValue={item.event.last_error}>
                      <span className="text-red-600">{item.event.last_error}</span>
                    </DetailRow>
                  ) : null}
                </dl>
              </section>
              <section className="border border-zinc-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="m-0 text-sm font-semibold text-zinc-900">Request Headers</h3>
                  <CopyButton
                    value={JSON.stringify(headers, null, 2)}
                    label="Copy all"
                  />
                </div>
                <HeadersPanel headers={headers} />
              </section>
            </div>
            <JsonBodyPanel title="Request Body" rawBody={resolveRawBody(item.event)} />
          </div>
        ) : (
          <ResponsePanel ack={ack} />
        )}
      </div>
    </div>
  )
}
