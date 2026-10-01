import { useEffect, useState } from 'react'
import type { Endpoint } from '../../types'

type Mode = 'edit' | 'new' | 'settings'

type Props = {
  mode: Mode
  endpoint: Endpoint | null
  bridgeToken: string
  adminKey: string
  onClose: () => void
  onSaveEdit: (input: {
    name: string
    forward_to: string
    bridgeToken: string
  }) => Promise<void>
  onCreate: (input: {
    name: string
    slug?: string
    forward_to: string
  }) => Promise<void>
  onDelete: () => Promise<void>
  onSaveAdminKey: (key: string) => void
}

const inputClass =
  'w-full border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-400'
const labelClass = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500'

export function EndpointPanel({
  mode,
  endpoint,
  bridgeToken,
  adminKey,
  onClose,
  onSaveEdit,
  onCreate,
  onDelete,
  onSaveAdminKey,
}: Props) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [forwardTo, setForwardTo] = useState('')
  const [token, setToken] = useState('')
  const [keyDraft, setKeyDraft] = useState(adminKey)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setError(null)
    setBusy(false)
    setKeyDraft(adminKey)
    if (mode === 'edit' && endpoint) {
      setName(endpoint.name)
      setSlug(endpoint.slug)
      setForwardTo(endpoint.forward_to)
      setToken(bridgeToken)
      return
    }
    if (mode === 'new') {
      setName('')
      setSlug('')
      setForwardTo('http://127.0.0.1:3000/webhooks')
      setToken('')
    }
  }, [mode, endpoint, bridgeToken, adminKey])

  async function handleDelete() {
    if (!endpoint) return
    const ok = window.confirm(
      `Delete endpoint “${endpoint.name}” (/h/${endpoint.slug})? This cannot be undone.`,
    )
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await onDelete()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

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
      return
    }
    setBusy(true)
    try {
      if (mode === 'edit') {
        await onSaveEdit({
          name: name.trim(),
          forward_to: forwardTo.trim(),
          bridgeToken: token.trim(),
        })
      } else {
        await onCreate({
          name: name.trim(),
          slug: slug.trim() || undefined,
          forward_to: forwardTo.trim(),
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-900/40 px-4 pt-20"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="endpoint-panel-title"
        className="w-full max-w-md border border-zinc-200 bg-white shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h2 id="endpoint-panel-title" className="m-0 text-sm font-semibold text-zinc-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="border border-zinc-300 px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-50"
          >
            Close
          </button>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3 p-4">
          {mode === 'settings' ? (
            <div>
              <label className={labelClass} htmlFor="admin-key">
                Admin API key
              </label>
              <input
                id="admin-key"
                className={inputClass}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                autoFocus
              />
              <p className="mt-1 mb-0 text-[11px] text-zinc-500">
                Sent as X-Admin-Key. Stored in this browser only.
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className={labelClass} htmlFor="ep-name">
                  Name
                </label>
                <input
                  id="ep-name"
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="ep-slug">
                  Slug{' '}
                  <span className="normal-case tracking-normal text-zinc-400">(optional)</span>
                </label>
                <input
                  id="ep-slug"
                  className={inputClass}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  disabled={mode === 'edit'}
                  placeholder="auto from name"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="ep-forward">
                  Forward to
                </label>
                <input
                  id="ep-forward"
                  className={inputClass}
                  value={forwardTo}
                  onChange={(e) => setForwardTo(e.target.value)}
                  placeholder="http://127.0.0.1:3000/webhooks"
                />
              </div>
              {mode === 'edit' ? (
                <div>
                  <label className={labelClass} htmlFor="ep-token">
                    Bridge token
                  </label>
                  <input
                    id="ep-token"
                    className={inputClass}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="secret_key from create"
                  />
                </div>
              ) : null}
            </>
          )}
          {error ? <p className="m-0 text-xs text-red-600">{error}</p> : null}
          <div className="flex items-center justify-between gap-2 pt-1">
            {mode === 'edit' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void handleDelete()
                }}
                className="border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
              >
                Delete
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="border border-zinc-900 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                {busy ? 'Saving…' : mode === 'edit' ? 'Save' : mode === 'new' ? 'Create' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
