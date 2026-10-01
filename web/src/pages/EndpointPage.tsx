import { useEffect, useState } from 'react'
import type { Endpoint } from '../types'

type Props = {
  endpoints: Endpoint[]
  selected: Endpoint | null
  onSelect: (ep: Endpoint) => void
  onCreate: (input: { name: string; slug?: string; forward_to?: string }) => Promise<{
    endpoint: Endpoint
    public_url: string
  }>
  onUpdateForwardTo: (id: string, forwardTo: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  bridgeToken: string
  onBridgeTokenChange: (token: string) => void
  adminKey: string
  onAdminKeyChange: (key: string) => void
}

export function EndpointPage({
  endpoints,
  selected,
  onSelect,
  onCreate,
  onUpdateForwardTo,
  onDelete,
  bridgeToken,
  onBridgeTokenChange,
  adminKey,
  onAdminKeyChange,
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
        onBridgeTokenChange(result.endpoint.secret_key)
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
    <div className="flex flex-col gap-6">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-[var(--muted)]">Admin API key</span>
        <input
          value={adminKey}
          onChange={(e) => onAdminKeyChange(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
        />
      </label>

      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-md border border-[var(--line)] bg-[var(--bg-elevated)] p-4"
      >
        <h2 className="m-0 text-lg font-semibold">Create endpoint</h2>
        <input
          required
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
        />
        <input
          placeholder="Slug (optional)"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
        />
        <input
          placeholder="Forward to (optional)"
          value={forwardTo}
          onChange={(e) => setForwardTo(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--bg)] disabled:opacity-40"
        >
          Create
        </button>
        {createdSecret && (
          <p className="m-0 break-all font-[family-name:var(--font-mono)] text-xs text-[var(--warn)]">
            Bridge secret (save now): {createdSecret}
          </p>
        )}
        {error && <p className="m-0 text-sm text-[var(--danger)]">{error}</p>}
      </form>

      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-lg font-semibold">Endpoints</h2>
        {endpoints.length === 0 && (
          <p className="m-0 text-sm text-[var(--muted)]">No endpoints yet.</p>
        )}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {endpoints.map((ep) => (
            <li key={ep.id}>
              <button
                type="button"
                onClick={() => onSelect(ep)}
                className={`w-full rounded-md border px-3 py-2 text-left ${
                  selected?.id === ep.id
                    ? 'border-[var(--accent)] bg-[var(--accent-dim)]/20'
                    : 'border-[var(--line)] bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="font-semibold">{ep.name}</div>
                <div className="mt-1 font-[family-name:var(--font-mono)] text-xs text-[var(--muted)]">
                  {ep.public_url || `/h/${ep.slug}`}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {selected && (
        <div className="flex flex-col gap-3 rounded-md border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="m-0 text-lg font-semibold">{selected.name}</h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDelete()}
              className="rounded-md border border-[var(--danger)] px-3 py-1.5 text-sm text-[var(--danger)] hover:bg-[var(--danger)]/10 disabled:opacity-40"
            >
              Delete
            </button>
          </div>
          <div>
            <div className="text-xs text-[var(--muted)]">Public URL</div>
            <code className="font-[family-name:var(--font-mono)] text-sm text-[var(--accent)]">
              {selected.public_url || `/h/${selected.slug}`}
            </code>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Forward to</span>
            <div className="flex gap-2">
              <input
                value={editForward}
                onChange={(e) => setEditForward(e.target.value)}
                className="flex-1 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
              />
              <button
                type="button"
                onClick={() => void handleSaveForward()}
                className="rounded-md border border-[var(--line)] px-3 py-2 text-sm"
              >
                Save
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Bridge token (secret_key)</span>
            <input
              value={bridgeToken}
              onChange={(e) => onBridgeTokenChange(e.target.value)}
              placeholder="ws_sec_…"
              className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-[family-name:var(--font-mono)] text-sm"
            />
            {!bridgeToken && (
              <span className="text-xs text-[var(--warn)]">
                Paste the bridge secret to connect the live socket.
              </span>
            )}
          </label>
        </div>
      )}
    </div>
  )
}
