type Props = {
  adminKey: string
  onAdminKeyChange: (key: string) => void
}

const inputClass =
  'w-full max-w-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-400'
const labelClass = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500'

export function SettingsView({ adminKey, onAdminKeyChange }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-zinc-200 bg-white px-3 py-2">
        <h1 className="m-0 text-sm font-semibold text-zinc-900">Settings</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <section className="max-w-lg border border-zinc-200 bg-white p-3">
          <h2 className="mb-3 m-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Admin API
          </h2>
          <label className="block">
            <span className={labelClass}>Admin API key</span>
            <input
              value={adminKey}
              onChange={(e) => onAdminKeyChange(e.target.value)}
              className={inputClass}
            />
          </label>
          <p className="mt-2 mb-0 text-xs text-zinc-500">
            Sent as <span className="font-mono">X-Admin-Key</span> on management requests. Stored in
            this browser only.
          </p>
        </section>
      </div>
    </div>
  )
}
