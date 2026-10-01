import type { ForwardingStatus, WebhookEvent } from '../types'

const statusColor: Record<ForwardingStatus, string> = {
  RECEIVED: 'text-[var(--muted)]',
  FORWARDING: 'text-[var(--warn)]',
  FORWARDED: 'text-[var(--accent)]',
  FAILED: 'text-[var(--danger)]',
  QUEUED: 'text-[var(--warn)]',
}

type Props = {
  events: WebhookEvent[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function EventFeed({ events, selectedId, onSelect }: Props) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-[var(--muted)]">No events yet. Send a webhook or use Send Test.</p>
    )
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {events.map((ev) => {
        const active = ev.id === selectedId
        return (
          <li key={ev.id}>
            <button
              type="button"
              onClick={() => onSelect(ev.id)}
              className={`w-full rounded-md border px-3 py-2 text-left transition ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-dim)]/30'
                  : 'border-[var(--line)] bg-[var(--bg-elevated)] hover:border-[var(--muted)]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-[family-name:var(--font-mono)] text-xs text-[var(--ink)]">
                  {ev.method} · {ev.id.slice(0, 8)}
                </span>
                <span className={`text-xs font-semibold ${statusColor[ev.forwarding_status]}`}>
                  {ev.forwarding_status}
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--muted)]">
                {new Date(ev.received_at).toLocaleTimeString()} · attempts {ev.attempt_count}
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
