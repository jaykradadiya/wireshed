import { CopyButton } from './CopyButton'

type Props = {
  slug: string
  secret: string
  publicUrl: string
  onDismiss: () => void
}

export function SecretToast({ slug, secret, publicUrl, onDismiss }: Props) {
  return (
    <div className="fixed bottom-4 right-4 z-50 w-full max-w-md border border-emerald-300 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-zinc-900">Endpoint created</div>
          <p className="mt-1 mb-0 text-xs text-zinc-600">
            Copy the bridge secret now — it may not be shown again.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="border border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-50"
        >
          Dismiss
        </button>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-zinc-500">
            URL
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-emerald-700">
            {publicUrl}
          </code>
          <CopyButton value={publicUrl} />
        </div>
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-zinc-500">
            Slug
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-800">{slug}</code>
          <CopyButton value={slug} />
        </div>
        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-zinc-500">
            Secret
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-900">{secret}</code>
          <CopyButton value={secret} label="Copy secret" />
        </div>
      </div>
    </div>
  )
}
