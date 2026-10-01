import { EndpointSwitcher } from '../components/EndpointSwitcher'
import type { Endpoint } from '../types'

type Props = {
  endpoints: readonly Endpoint[]
  active: Endpoint | null
  onSelectEndpoint: (ep: Endpoint) => void
  publicUrl: string
  connected: boolean
  bridgeToken: string
  onBridgeTokenChange: (token: string) => void
  bridgeEnabled: boolean
  onBridgeEnabledChange: (value: boolean) => void
  forwarding: boolean
  onForwardingChange: (value: boolean) => void
}

const inputClass =
  'w-full border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-400'
const labelClass = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500'

export function TunnelsView({
  endpoints,
  active,
  onSelectEndpoint,
  publicUrl,
  connected,
  bridgeToken,
  onBridgeTokenChange,
  bridgeEnabled,
  onBridgeEnabledChange,
  forwarding,
  onForwardingChange,
}: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-zinc-200 bg-white px-3 py-2">
        <h1 className="m-0 text-sm font-semibold text-zinc-900">Tunnels</h1>
      </div>
      <EndpointSwitcher
        endpoints={endpoints}
        activeId={active?.id ?? null}
        onSelect={onSelectEndpoint}
        connected={connected}
        publicUrl={publicUrl}
      />
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {!active ? (
          <p className="m-0 text-sm text-zinc-500">Create an endpoint before configuring the tunnel.</p>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-4">
            <section className="border border-zinc-200 bg-white p-3">
              <h2 className="mb-3 m-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Browser bridge
              </h2>
              <label className="mb-3 block">
                <span className={labelClass}>Bridge token (secret_key)</span>
                <input
                  value={bridgeToken}
                  onChange={(e) => onBridgeTokenChange(e.target.value)}
                  placeholder="ws_sec_…"
                  className={inputClass}
                />
                {!bridgeToken ? (
                  <span className="mt-1 block text-[11px] text-orange-700">
                    Paste the bridge secret shown when the endpoint was created.
                  </span>
                ) : null}
              </label>
              <div className="flex flex-col gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-800 select-none">
                  <input
                    type="checkbox"
                    checked={bridgeEnabled}
                    onChange={(e) => onBridgeEnabledChange(e.target.checked)}
                  />
                  Keep bridge socket open
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-800 select-none">
                  <input
                    type="checkbox"
                    checked={forwarding}
                    onChange={(e) => onForwardingChange(e.target.checked)}
                  />
                  Enable local forwarding
                </label>
              </div>
              <div className="mt-3 font-mono text-xs text-zinc-600">
                Forward target:{' '}
                <span className="text-zinc-900">
                  {active.forward_to || 'not set — edit under Endpoints'}
                </span>
              </div>
              <div
                className={`mt-3 font-mono text-xs ${
                  connected ? 'text-emerald-700' : 'text-zinc-400'
                }`}
              >
                {connected ? '● Connected' : '○ Disconnected'}
              </div>
            </section>

            {forwarding ? (
              <section className="border border-zinc-200 bg-white p-3">
                <h2 className="mb-2 m-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Local forwarding requirements
                </h2>
                <ol className="m-0 list-decimal space-y-1.5 pl-4 text-xs text-zinc-600">
                  <li>API must allow the WireShed dashboard origin in CORS.</li>
                  <li>API must allow the webhook HTTP methods (usually POST).</li>
                  <li>API must handle Private Network Access / local network permission prompts.</li>
                </ol>
                <pre className="mt-3 mb-0 overflow-x-auto bg-zinc-50 p-3 font-mono text-[11px] text-zinc-800">
{`CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
]`}
                </pre>
              </section>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
