import { useEffect, useState } from 'react'
import type { ForwardingStatus, WebhookEventView } from '../../types'
import { formatRelativeTime } from '../../lib/relativeTime'

type Props = {
  events: readonly WebhookEventView[]
  selectedId: string | null
  onSelect: (id: string) => void
  canReplay: boolean
  onReplay: (id: string) => void
  flashingIds: ReadonlySet<string>
}

const TICK_MS = 1000

function shortId(id: string): string {
  if (id.length <= 8) return id
  return id.slice(-8)
}

function methodBadgeClass(method: string): string {
  const upper = method.toUpperCase()
  if (upper === 'POST') return 'bg-emerald-50 text-emerald-700'
  if (upper === 'GET') return 'bg-sky-50 text-sky-700'
  if (upper === 'PUT' || upper === 'PATCH') return 'bg-orange-50 text-orange-700'
  if (upper === 'DELETE') return 'bg-red-50 text-red-700'
  return 'bg-zinc-100 text-zinc-600'
}

function statusBadgeClass(status: number | null, forwarding: ForwardingStatus): string {
  if (status !== null) {
    if (status >= 500) return 'bg-red-100 text-red-800'
    if (status >= 400) return 'bg-orange-50 text-orange-700'
    if (status >= 200 && status < 300) return 'bg-emerald-50 text-emerald-700'
    return 'bg-zinc-100 text-zinc-600'
  }
  switch (forwarding) {
    case 'FAILED':
      return 'bg-red-100 text-red-800'
    case 'FORWARDING':
    case 'QUEUED':
      return 'bg-orange-50 text-orange-700'
    case 'FORWARDED':
      return 'bg-emerald-50 text-emerald-700'
    default:
      return 'bg-zinc-100 text-zinc-500'
  }
}

function isFailure(status: number | null, forwarding: ForwardingStatus): boolean {
  if (status !== null && status >= 500) return true
  return forwarding === 'FAILED'
}

export function EventFeedTable({
  events,
  selectedId,
  onSelect,
  canReplay,
  onReplay,
  flashingIds,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="flex h-full min-h-0 flex-col border-r border-zinc-200 bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-3 py-2">
        <h2 className="m-0 text-sm font-semibold text-zinc-900">Messages</h2>
        <span className="font-mono text-[11px] text-zinc-500">{events.length}</span>
      </div>
      {events.length === 0 ? (
        <div className="px-3 py-6 text-sm text-zinc-500">
          Waiting for the first request. Use Send Test to inject one.
        </div>
      ) : (
        <ul className="m-0 min-h-0 flex-1 list-none overflow-auto p-0">
          {events.map((row) => {
            const active = row.event.id === selectedId
            const failed = isFailure(row.status_code, row.event.forwarding_status)
            const flashing = flashingIds.has(row.event.id)
            const statusLabel =
              row.status_code !== null ? String(row.status_code) : row.event.forwarding_status
            return (
              <li key={row.event.id} className="border-b border-zinc-100">
                <div
                  className={`flex items-stretch border-l-2 transition-colors duration-500 ${
                    active
                      ? failed
                        ? 'border-l-red-700 bg-red-50'
                        : 'border-l-zinc-900 bg-zinc-100'
                      : failed
                        ? 'border-l-red-500 bg-red-50/70 hover:bg-red-50'
                        : flashing
                          ? 'border-l-emerald-500 bg-emerald-50'
                          : 'border-l-transparent hover:bg-zinc-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(row.event.id)}
                    className="min-w-0 flex-1 px-3 py-2.5 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-block px-1.5 py-0.5 font-mono text-[11px] font-semibold ${methodBadgeClass(row.event.method)}`}
                      >
                        {row.event.method}
                      </span>
                      <span
                        className={`inline-block px-1.5 py-0.5 font-mono text-[11px] font-medium ${statusBadgeClass(row.status_code, row.event.forwarding_status)}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="font-mono text-xs text-zinc-800">{shortId(row.event.id)}</span>
                    </div>
                    <span
                      className={`mt-1 block text-[11px] ${failed ? 'text-red-600' : 'text-zinc-500'}`}
                      title={new Date(row.event.received_at).toLocaleString()}
                    >
                      {formatRelativeTime(row.event.received_at, nowMs)}
                    </span>
                    {row.event.last_error ? (
                      <span className="mt-1 block truncate font-mono text-[10px] text-red-600">
                        {row.event.last_error}
                      </span>
                    ) : null}
                  </button>
                  <div className="flex items-center pr-2">
                    <button
                      type="button"
                      disabled={!canReplay}
                      title={
                        canReplay
                          ? 'Resend to forward location'
                          : 'Requires bridge connected, forwarding on, and forward_to set'
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        onReplay(row.event.id)
                      }}
                      className="border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Replay
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
