import { useEffect, useState } from 'react'
import type { Endpoint } from '../types'

type Props = {
  endpoints: readonly Endpoint[]
  selected: Endpoint | null
  onSelect: (ep: Endpoint) => void
  onCreate: (input: { name: string; slug?: string; forward_to?: string }) => Promise<{
    endpoint: Endpoint
    public_url: string
  }>
  onUpdateForwardTo: (id: string, forwardTo: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  loading?: boolean
}

const inputClass =
  'w-full border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-400'
const labelClass = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500'

export function EndpointsView({
  endpoints,
  selected,
  onSelect,
  onCreate,
  onUpdateForwardTo,
  onDelete,
  loading,
}: Props) {
  const [name, setName] = useState('Stripe Payments')
  const [slug, setSlug] = useState('')
  const [forwardTo, setForwardTo] = useState('')
  const [editForward, setEditForward] = useState('')
  const [busy, setBusy] = useState(false)
  const [createdSecret, setCreatedSecret] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (selected) {
      setEditForward(selected.forward_to || '')
    }
  }, [selected?.id, selected?.forward_to])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await onCreate({
        name,
        slug: slug || undefined,
        forward_to: forwardTo.trim() || undefined,
      })
      if (result.endpoint.secret_key) {
        setCreatedSecret(result.endpoint.secret_key)
      }
      onSelect(result.endpoint)
      setEditForward(result.endpoint.forward_to || '')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'create failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveForward() {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      await onUpdateForwardTo(selected.id, editForward)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'update failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!selected) return
    if (!window.confirm(`Delete endpoint “${selected.name}”? This removes all stored events.`)) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onDelete(selected.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-zinc-200 bg-white px-3 py-2">
        <h1 className="m-0 text-sm font-semibold text-zinc-900">Endpoints</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto grid max-w-5xl gap-4 p-4 lg:grid-cols-[320px_1fr]">
          <div className="flex flex-col gap-4">
            <form onSubmit={handleCreate} className="border border-zinc-200 bg-white p-3">
              <h2 className="mb-3 m-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Create
              </h2>
              <label className="mb-2 block">
                <span className={labelClass}>Name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="mb-2 block">
                <span className={labelClass}>Slug</span>
                <input
                  placeholder="optional"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="mb-3 block">
                <span className={labelClass}>Forward to</span>
                <input
                  placeholder="http://127.0.0.1:3000/webhooks"
                  value={forwardTo}
                  onChange={(e) => setForwardTo(e.target.value)}
                  className={inputClass}
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="border border-zinc-900 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
              >
                Create endpoint
              </button>
              {createdSecret ? (
                <p className="mt-3 mb-0 break-all font-mono text-[11px] text-orange-700">
                  Bridge secret (save now): {createdSecret}
                </p>
              ) : null}
              {error ? <p className="mt-2 mb-0 text-xs text-red-600">{error}</p> : null}
            </form>

            <div className="border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                All endpoints
              </div>
              {loading && endpoints.length === 0 ? (
                <p className="m-0 px-3 py-4 text-xs text-zinc-500">Loading…</p>
              ) : null}
              {!loading && endpoints.length === 0 ? (
                <p className="m-0 px-3 py-4 text-xs text-zinc-500">No endpoints yet.</p>
              ) : null}
              <ul className="m-0 list-none p-0">
                {endpoints.map((ep) => {
                  const active = selected?.id === ep.id
                  return (
                    <li key={ep.id} className="border-b border-zinc-100 last:border-b-0">
                      <button
                        type="button"
                        onClick={() => onSelect(ep)}
                        className={`w-full border-l-2 px-3 py-2 text-left ${
                          active
                            ? 'border-l-zinc-900 bg-zinc-100'
                            : 'border-l-transparent hover:bg-zinc-50'
                        }`}
                      >
                        <div className="text-sm font-medium text-zinc-900">{ep.name}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {ep.public_url || `/h/${ep.slug}`}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>

          <div className="border border-zinc-200 bg-white p-3">
            {!selected ? (
              <p className="m-0 text-sm text-zinc-500">Select an endpoint to edit.</p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-sm font-semibold text-zinc-900">{selected.name}</h2>
                    <div className="mt-1 font-mono text-[11px] text-zinc-500">{selected.slug}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-40"
                  >
                    Delete
                  </button>
                </div>
                <div>
                  <div className={labelClass}>Public URL</div>
                  <code className="break-all font-mono text-xs text-zinc-800">
                    {selected.public_url || `/h/${selected.slug}`}
                  </code>
                </div>
                <label className="block">
                  <span className={labelClass}>Forward to</span>
                  <div className="flex gap-2">
                    <input
                      value={editForward}
                      onChange={(e) => setEditForward(e.target.value)}
                      className={inputClass}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveForward()}
                      className="shrink-0 border border-zinc-300 px-3 py-1.5 text-xs text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </label>
                <div>
                  <div className={labelClass}>Status</div>
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] ${
                      selected.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {selected.is_active ? 'active' : 'inactive'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
