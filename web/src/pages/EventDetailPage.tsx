import type { EventDetail } from '../types'
import { isInspectOnlyError } from '../lib/forwarding'

type Props = {
  detail: EventDetail | null
  loading: boolean
  onReplay: () => void
}

export function EventDetailPage({ detail, loading, onReplay }: Props) {
  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Loading event…</p>
  }
  if (!detail) {
    return <p className="text-sm text-[var(--muted)]">Select an event to inspect the full trace.</p>
  }
  const { event, attempts } = detail
  const last = attempts.length > 0 ? attempts[attempts.length - 1] : null
  const cloudTime = new Date(event.received_at).toLocaleTimeString(undefined, {
    hour12: false,
    fractionalSecondDigits: 3,
  } as Intl.DateTimeFormatOptions)
  const localTime = last
    ? new Date(last.attempted_at).toLocaleTimeString(undefined, {
        hour12: false,
        fractionalSecondDigits: 3,
      } as Intl.DateTimeFormatOptions)
    : '—'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold">Webhook Event</h2>
        <button
          type="button"
          onClick={onReplay}
          className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm hover:border-[var(--accent)]"
        >
          Replay
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric
          label={last?.response_status ? `${last.response_status}` : event.forwarding_status}
          sub={last ? `${last.duration_ms}ms` : 'no local attempt'}
        />
        <Metric label="Cloud received" sub={cloudTime} />
        <Metric label="Local API" sub={localTime} />
      </div>
      {event.last_error && (
        <p
          className={
            isInspectOnlyError(event.last_error)
              ? 'm-0 text-sm text-[var(--muted)]'
              : 'm-0 text-sm text-[var(--danger)]'
          }
        >
          {event.last_error}
        </p>
      )}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-[var(--muted)]">Raw body</h3>
        <pre className="max-h-64 overflow-auto rounded-md bg-[var(--bg)] p-3 font-[family-name:var(--font-mono)] text-xs">
          {event.raw_body}
        </pre>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-[var(--muted)]">Attempts</h3>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {attempts.map((a) => (
            <li
              key={a.id}
              className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-xs"
            >
              {a.response_status ?? 'err'} · {a.duration_ms}ms · {a.endpoint_target}
              {a.error ? ` · ${a.error}` : ''}
            </li>
          ))}
          {attempts.length === 0 && (
            <li className="text-sm text-[var(--muted)]">No attempts yet.</li>
          )}
        </ul>
      </section>
    </div>
  )
}

function Metric({ label, sub }: { label: string; sub: string }) {
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-3">
      <div className="text-lg font-semibold text-[var(--ink)]">{label}</div>
      <div className="mt-1 text-xs text-[var(--muted)]">{sub}</div>
    </div>
  )
}
