import type { Endpoint } from '../types'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  onSelect: (ep: Endpoint) => void
  connected?: boolean
  publicUrl?: string
}

export function EndpointSwitcher({
  endpoints,
  activeId,
  onSelect,
  connected,
  publicUrl,
}: Props) {
  if (endpoints.length === 0) {
    return (
      <div className="border-b border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-500">
        No endpoints yet — create one under Endpoints.
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 bg-white px-3 py-2">
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        <span>Endpoint</span>
        <select
          value={activeId ?? ''}
          onChange={(e) => {
            const ep = endpoints.find((x) => x.id === e.target.value)
            if (ep) onSelect(ep)
          }}
          className="border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900"
        >
          {endpoints.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.slug}
            </option>
          ))}
        </select>
      </label>
      {publicUrl ? (
        <code className="truncate font-mono text-[11px] text-zinc-500">{publicUrl}</code>
      ) : null}
      {typeof connected === 'boolean' ? (
        <span
          className={`ml-auto font-mono text-[11px] ${
            connected ? 'text-emerald-700' : 'text-zinc-400'
          }`}
        >
          {connected ? 'bridge connected' : 'bridge offline'}
        </span>
      ) : null}
    </div>
  )
}
