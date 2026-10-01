import type { Endpoint } from '../../types'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  onSelect: (id: string) => void
  onEdit: () => void
  onNew: () => void
  onDelete: () => void
  onSettings: () => void
}

export function TopBar({
  endpoints,
  activeId,
  onSelect,
  onEdit,
  onNew,
  onDelete,
  onSettings,
}: Props) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-zinc-200 bg-white px-4">
      <div className="shrink-0 text-sm font-semibold tracking-tight text-zinc-900">WireShed</div>

      <label className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
          Switch
        </span>
        <select
          value={activeId ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className="min-w-0 max-w-xs flex-1 border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-400"
        >
          {endpoints.length === 0 ? (
            <option value="">No endpoints</option>
          ) : (
            endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.name} · /h/{ep.slug}
              </option>
            ))
          )}
        </select>
      </label>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onEdit}
          disabled={!activeId}
          className="border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onNew}
          className="border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
        >
          New
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={!activeId}
          className="border border-red-300 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={onSettings}
          className="border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
        >
          Settings
        </button>
      </div>
    </header>
  )
}
